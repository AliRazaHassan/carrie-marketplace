import { z } from "zod";
import type { SupportConversationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { enforceRateLimit } from "@/lib/rate-limit";

export const supportReplySchema = z.object({
  body: z.string().trim().min(1, "Enter a reply").max(4000),
});

export const supportStatusSchema = z.object({
  status: z.enum(["WAITING_AGENT", "ASSIGNED", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"]),
  assignToSelf: z.boolean().optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function listSupportConversations(params: {
  status?: SupportConversationStatus | "open" | "all";
  q?: string;
  take?: number;
}) {
  const take = Math.min(params.take ?? 50, 100);
  const statusFilter =
    !params.status || params.status === "all"
      ? undefined
      : params.status === "open"
        ? { in: ["NEW", "AI_HANDLING", "WAITING_AGENT", "ASSIGNED", "WAITING_CUSTOMER"] as SupportConversationStatus[] }
        : params.status;

  return db.aiConversation.findMany({
    where: {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(params.q?.trim()
        ? {
            OR: [
              { subject: { contains: params.q.trim(), mode: "insensitive" } },
              { lastMessageText: { contains: params.q.trim(), mode: "insensitive" } },
              { user: { email: { contains: params.q.trim(), mode: "insensitive" } } },
              { user: { name: { contains: params.q.trim(), mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ adminUnreadCount: "desc" }, { updatedAt: "desc" }],
    take,
    include: {
      user: { select: { id: true, name: true, email: true } },
      assignedAdmin: { select: { id: true, name: true, email: true } },
      _count: { select: { messages: true, attachments: true } },
    },
  });
}

export async function getSupportConversation(actor: Actor | null, id: string) {
  requireAdmin(actor);
  const conversation = await db.aiConversation.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      assignedAdmin: { select: { id: true, name: true, email: true } },
      supportTicket: { select: { id: true, subject: true, status: true } },
      messages: { orderBy: { createdAt: "asc" }, take: 500 },
      attachments: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!conversation) throw notFound("Conversation");
  return conversation;
}

export async function replyAsAgent(actor: Actor | null, conversationId: string, input: z.infer<typeof supportReplySchema>) {
  const admin = requireAdmin(actor);
  const data = supportReplySchema.parse(input);
  await enforceRateLimit(`support-reply:${admin.userId}`, 120, 3600, "Reply limit reached. Try again later.");

  return db.$transaction(async (tx) => {
    const c = await tx.aiConversation.findUnique({ where: { id: conversationId } });
    if (!c) throw notFound("Conversation");
    if (c.status === "CLOSED") throw new AppError("CONFLICT", "This conversation is closed");

    await tx.aiMessage.create({
      data: {
        conversationId,
        role: "agent",
        content: data.body,
        productIds: [],
        provider: "human",
      },
    });
    const updated = await tx.aiConversation.update({
      where: { id: conversationId },
      data: {
        status: c.status === "RESOLVED" ? "ASSIGNED" : c.assignedAdminId ? "ASSIGNED" : "WAITING_CUSTOMER",
        assignedAdminId: c.assignedAdminId ?? admin.userId,
        lastMessageText: data.body.slice(0, 280),
        adminUnreadCount: 0,
        customerUnreadCount: { increment: 1 },
        resolvedAt: null,
      },
    });
    await audit(tx, admin, "support.reply", "AiConversation", conversationId, { preview: data.body.slice(0, 120) });
    return updated;
  });
}

export async function updateSupportConversation(actor: Actor | null, conversationId: string, input: z.infer<typeof supportStatusSchema>) {
  const admin = requireAdmin(actor);
  const data = supportStatusSchema.parse(input);
  const c = await db.aiConversation.findUnique({ where: { id: conversationId } });
  if (!c) throw notFound("Conversation");

  const updated = await db.aiConversation.update({
    where: { id: conversationId },
    data: {
      status: data.status,
      assignedAdminId: data.assignToSelf ? admin.userId : data.status === "WAITING_AGENT" ? null : c.assignedAdminId ?? (data.status === "ASSIGNED" ? admin.userId : c.assignedAdminId),
      internalNotes: data.note !== undefined ? data.note : undefined,
      resolvedAt: data.status === "RESOLVED" || data.status === "CLOSED" ? new Date() : null,
      adminUnreadCount: data.status === "RESOLVED" || data.status === "CLOSED" ? 0 : undefined,
    },
  });
  await audit(db, admin, "support.status", "AiConversation", conversationId, { status: data.status });
  return updated;
}

export async function markSupportRead(actor: Actor | null, conversationId: string) {
  requireAdmin(actor);
  await db.aiConversation.updateMany({ where: { id: conversationId }, data: { adminUnreadCount: 0 } });
}
