import { createHash } from "node:crypto";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enforceRateLimit } from "@/lib/rate-limit";
import { MAX_CHAT_ATTACHMENT_BYTES, readPrivateAttachment, storePrivateAttachment } from "@/lib/storage";

const SAFE_NAME = /^[\w.\- ()[\]]{1,180}$/;

export async function assertConversationParticipant(
  conversationId: string,
  actor: Actor | null,
  clientKey: string | null,
) {
  const conversation = await db.aiConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, clientKey: true, userId: true, status: true },
  });
  if (!conversation) throw notFound("Conversation");
  if (actor?.role === "ADMIN") return conversation;
  if (actor?.userId && conversation.userId === actor.userId) return conversation;
  if (clientKey && conversation.clientKey === clientKey) return conversation;
  throw forbidden();
}

function sanitizeOriginalName(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() || "attachment";
  const cleaned = base.replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 180);
  if (!SAFE_NAME.test(cleaned)) return "attachment";
  const lower = cleaned.toLowerCase();
  if (lower.endsWith(".exe") || lower.endsWith(".bat") || lower.endsWith(".cmd") || lower.endsWith(".js") || lower.endsWith(".msi")) {
    throw new AppError("VALIDATION_FAILED", "Executable files are not allowed");
  }
  return cleaned;
}

/** Customer/guest upload into an existing shopping-support conversation. */
export async function uploadChatAttachment(opts: {
  actor: Actor | null;
  clientKey: string;
  conversationId: string;
  originalName: string;
  buf: Buffer;
}) {
  const conversation = await assertConversationParticipant(opts.conversationId, opts.actor, opts.clientKey);
  await enforceRateLimit(
    `chat-attach:${opts.actor?.userId ?? opts.clientKey}`,
    20,
    3600,
    "Attachment upload limit reached. Try again later.",
  );
  if (opts.buf.length > MAX_CHAT_ATTACHMENT_BYTES) {
    throw new AppError("VALIDATION_FAILED", "Attachments must be 10 MB or smaller");
  }

  const originalName = sanitizeOriginalName(opts.originalName);
  const stored = await storePrivateAttachment(conversation.id, opts.buf, originalName);

  const result = await db.$transaction(async (tx) => {
    const message = await tx.aiMessage.create({
      data: {
        conversationId: conversation.id,
        role: "user",
        content: `Shared a file: ${originalName}`,
        productIds: [],
        deliveryStatus: "SENT",
      },
    });
    const attachment = await tx.chatAttachment.create({
      data: {
        conversationId: conversation.id,
        messageId: message.id,
        uploadedById: opts.actor?.userId ?? null,
        originalName,
        storageKey: stored.storageKey,
        mimeType: stored.mime,
        sizeBytes: stored.bytes,
        sha256: stored.sha256,
      },
    });
    await tx.aiConversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageText: `📎 ${originalName}`.slice(0, 280),
        adminUnreadCount: { increment: 1 },
        updatedAt: new Date(),
        ...(opts.actor?.userId && !conversation.userId ? { userId: opts.actor.userId } : {}),
      },
    });
    return { attachment, message };
  });

  return {
    id: result.attachment.id,
    messageId: result.message.id,
    originalName: result.attachment.originalName,
    mimeType: result.attachment.mimeType,
    sizeBytes: result.attachment.sizeBytes,
    downloadUrl: `/api/chat/attachments/${result.attachment.id}`,
    previewable: result.attachment.mimeType.startsWith("image/"),
  };
}

/** Authenticated download for conversation participants and admins. */
export async function downloadChatAttachment(opts: {
  actor: Actor | null;
  clientKey: string | null;
  attachmentId: string;
  auditAccess?: boolean;
}) {
  const attachment = await db.chatAttachment.findUnique({
    where: { id: opts.attachmentId },
    include: { conversation: { select: { id: true, clientKey: true, userId: true } } },
  });
  if (!attachment) throw notFound("Attachment");

  const isAdmin = opts.actor?.role === "ADMIN";
  const isOwner = opts.actor?.userId && attachment.conversation.userId === opts.actor.userId;
  const isGuest = opts.clientKey && attachment.conversation.clientKey === opts.clientKey;
  if (!isAdmin && !isOwner && !isGuest) throw forbidden();

  const data = await readPrivateAttachment(attachment.storageKey);
  if (!data) throw notFound("Attachment file");

  if (attachment.sha256) {
    const hash = createHash("sha256").update(data).digest("hex");
    if (hash !== attachment.sha256) throw new AppError("INTERNAL", "Attachment integrity check failed");
  }

  if (isAdmin && opts.auditAccess) {
    await audit(db, opts.actor!, "support.attachment_download", "ChatAttachment", attachment.id, {
      conversationId: attachment.conversationId,
      originalName: attachment.originalName,
    });
  }

  return {
    data,
    mimeType: attachment.mimeType,
    originalName: attachment.originalName,
    sizeBytes: attachment.sizeBytes,
  };
}

export async function requireAdminAttachmentAccess(actor: Actor | null, attachmentId: string) {
  requireAdmin(actor);
  return downloadChatAttachment({ actor, clientKey: null, attachmentId, auditAccess: true });
}
