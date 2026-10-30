import { z } from "zod";
import type { Actor } from "@/lib/auth/actor";
import { requireActor, requireOperatingVendor } from "@/lib/auth/actor";
import { AppError, forbidden, notFound, unauthenticated } from "@/lib/errors";
import { db } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, "Write a message").max(2000),
});

export const startSchema = z.object({
  vendorId: z.string().min(1),
  productId: z.string().optional(),
  body: z.string().trim().min(1).max(2000),
});

async function activeVendor(vendorId: string) {
  const vendor = await db.vendor.findFirst({
    where: { id: vendorId, status: { in: ["APPROVED", "ACTIVE"] } },
    select: { id: true, name: true, slug: true, logoUrl: true, ownerId: true },
  });
  if (!vendor) throw notFound("Shop");
  return vendor;
}

export async function findConversation(actor: Actor | null, vendorId: string) {
  const user = requireActor(actor);
  if (!vendorId.trim()) throw new AppError("BAD_REQUEST", "vendorId is required");
  await activeVendor(vendorId);
  const existing = await db.shopConversation.findUnique({
    where: { buyerId_vendorId: { buyerId: user.userId, vendorId } },
    select: { id: true },
  });
  return { conversationId: existing?.id ?? null };
}

export async function listBuyerConversations(actor: Actor | null) {
  const user = requireActor(actor);
  return db.shopConversation.findMany({
    where: { buyerId: user.userId },
    orderBy: { lastMessageAt: "desc" },
    take: 50,
    include: {
      vendor: { select: { id: true, name: true, slug: true, logoUrl: true } },
    },
  });
}

export async function listVendorConversations(actor: Actor | null) {
  const vendor = requireOperatingVendor(actor);
  return db.shopConversation.findMany({
    where: { vendorId: vendor.vendorId },
    orderBy: { lastMessageAt: "desc" },
    take: 50,
    include: {
      buyer: { select: { id: true, name: true, email: true } },
    },
  });
}

async function assertAccess(conversationId: string, actor: Actor, asVendor: boolean) {
  const conv = await db.shopConversation.findUnique({
    where: { id: conversationId },
    include: {
      vendor: { select: { id: true, name: true, slug: true, logoUrl: true, ownerId: true } },
      buyer: { select: { id: true, name: true, email: true } },
      product: { select: { id: true, slug: true, title: true } },
    },
  });
  if (!conv) throw notFound("Conversation");
  if (asVendor) {
    if (conv.vendor.ownerId !== actor.userId && actor.role !== "ADMIN") throw forbidden();
  } else if (conv.buyerId !== actor.userId && actor.role !== "ADMIN") {
    throw forbidden();
  }
  return conv;
}

export async function getConversation(actor: Actor | null, conversationId: string, asVendor = false) {
  const user = requireActor(actor);
  return assertAccess(conversationId, user, asVendor);
}

export async function listMessages(actor: Actor | null, conversationId: string, asVendor = false) {
  const user = requireActor(actor);
  const conv = await assertAccess(conversationId, user, asVendor);
  const messages = await db.shopMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: { author: { select: { id: true, name: true } } },
  });
  // Mark read for the reading side
  if (asVendor && conv.vendorUnreadCount > 0) {
    await db.shopConversation.update({ where: { id: conversationId }, data: { vendorUnreadCount: 0 } });
  } else if (!asVendor && conv.buyerUnreadCount > 0) {
    await db.shopConversation.update({ where: { id: conversationId }, data: { buyerUnreadCount: 0 } });
  }
  return { conversation: conv, messages };
}

/** Creates conversation + first message atomically (Fiore: never empty rows). */
export async function startConversation(actor: Actor | null, input: z.infer<typeof startSchema>) {
  const user = requireActor(actor);
  const data = startSchema.parse(input);
  const vendor = await activeVendor(data.vendorId);
  if (vendor.ownerId === user.userId) throw new AppError("BAD_REQUEST", "You cannot message your own shop");
  await enforceRateLimit(`shop-chat:${user.userId}`, 40, 3600, "Message limit reached. Try again later.");

  if (data.productId) {
    const product = await db.product.findFirst({ where: { id: data.productId, vendorId: vendor.id, status: "PUBLISHED" }, select: { id: true } });
    if (!product) throw notFound("Product");
  }

  const existing = await db.shopConversation.findUnique({
    where: { buyerId_vendorId: { buyerId: user.userId, vendorId: vendor.id } },
    select: { id: true },
  });
  if (existing) {
    return sendBuyerMessage(actor, existing.id, { body: data.body });
  }

  const conv = await db.$transaction(async (tx) => {
    const created = await tx.shopConversation.create({
      data: {
        buyerId: user.userId,
        vendorId: vendor.id,
        productId: data.productId ?? null,
        subject: "Shop inquiry",
        lastMessageAt: new Date(),
        lastMessageText: data.body.slice(0, 120),
        vendorUnreadCount: 1,
        buyerUnreadCount: 0,
      },
    });
    await tx.shopMessage.create({
      data: {
        conversationId: created.id,
        authorId: user.userId,
        authorSide: "BUYER",
        body: data.body,
      },
    });
    return created;
  });
  return { conversationId: conv.id };
}

export async function sendBuyerMessage(actor: Actor | null, conversationId: string, input: z.infer<typeof sendMessageSchema>) {
  const user = requireActor(actor);
  const body = sendMessageSchema.parse(input).body;
  await enforceRateLimit(`shop-chat:${user.userId}`, 40, 3600, "Message limit reached. Try again later.");
  const conv = await assertAccess(conversationId, user, false);
  await db.$transaction([
    db.shopMessage.create({
      data: { conversationId: conv.id, authorId: user.userId, authorSide: "BUYER", body },
    }),
    db.shopConversation.update({
      where: { id: conv.id },
      data: {
        lastMessageAt: new Date(),
        lastMessageText: body.slice(0, 120),
        vendorUnreadCount: { increment: 1 },
      },
    }),
  ]);
  return { ok: true };
}

export async function sendVendorMessage(actor: Actor | null, conversationId: string, input: z.infer<typeof sendMessageSchema>) {
  const vendorActor = requireOperatingVendor(actor);
  const body = sendMessageSchema.parse(input).body;
  await enforceRateLimit(`shop-chat-v:${vendorActor.userId}`, 60, 3600, "Message limit reached. Try again later.");
  const conv = await assertAccess(conversationId, vendorActor, true);
  await db.$transaction([
    db.shopMessage.create({
      data: { conversationId: conv.id, authorId: vendorActor.userId, authorSide: "VENDOR", body },
    }),
    db.shopConversation.update({
      where: { id: conv.id },
      data: {
        lastMessageAt: new Date(),
        lastMessageText: body.slice(0, 120),
        buyerUnreadCount: { increment: 1 },
      },
    }),
  ]);
  return { ok: true };
}

export async function vendorUnread(actor: Actor | null) {
  if (!actor) throw unauthenticated();
  const vendor = requireOperatingVendor(actor);
  const rows = await db.shopConversation.aggregate({
    where: { vendorId: vendor.vendorId },
    _sum: { vendorUnreadCount: true },
  });
  return { count: rows._sum.vendorUnreadCount ?? 0 };
}

export async function buyerUnread(actor: Actor | null) {
  const user = requireActor(actor);
  const rows = await db.shopConversation.aggregate({
    where: { buyerId: user.userId },
    _sum: { buyerUnreadCount: true },
  });
  return { count: rows._sum.buyerUnreadCount ?? 0 };
}
