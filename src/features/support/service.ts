import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { personName } from "@/lib/contact-fields";
import { appUrl, enqueue, notifyAdmins } from "@/features/notifications/service";

export const ticketSchema = z.object({
  name: personName,
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  subject: z.string().trim().min(3, "Enter a subject (3+ characters)").max(150),
  message: z.string().trim().min(10, "Please describe the issue (10+ characters)").max(5000),
  orderNumber: z.string().trim().max(20).optional().or(z.literal("").transform(() => undefined)),
  vendorSlug: z.string().trim().max(80).optional().or(z.literal("").transform(() => undefined)),
});

export async function createTicket(actor: Actor | null, input: z.infer<typeof ticketSchema>) {
  const data = ticketSchema.parse(input);
  let orderId: string | null = null;
  let vendorId: string | null = null;
  if (data.orderNumber) {
    const order = await db.order.findUnique({ where: { number: data.orderNumber.toUpperCase() } });
    // Orders can only be referenced by their owner; never confirm existence to others.
    if (order && actor && order.customerId === actor.userId) orderId = order.id;
  }
  if (data.vendorSlug) {
    const vendor = await db.vendor.findUnique({ where: { slug: data.vendorSlug } });
    if (vendor && ["APPROVED", "ACTIVE"].includes(vendor.status)) vendorId = vendor.id;
  }
  return db.$transaction(async (tx) => {
    const t = await tx.supportTicket.create({
      data: { userId: actor?.userId ?? null, email: actor?.email ?? data.email, name: data.name, subject: data.subject, orderId, vendorId, messages: { create: { authorId: actor?.userId ?? null, authorRole: actor?.role ?? "GUEST", body: data.message } } },
    });
    await notifyAdmins(tx, "admin.alert", { title: `Support: ${data.subject}`, message: `${data.name} <${data.email}>: ${data.message.slice(0, 500)}\n\n${appUrl(`/admin/support/${t.id}`)}` }, `support.new:${t.id}`);
    if (vendorId) {
      const v = await tx.vendor.findUniqueOrThrow({ where: { id: vendorId }, include: { owner: true } });
      await enqueue(tx, { userId: v.ownerId, toEmail: v.owner.email, template: "admin.alert", data: { title: `Customer inquiry: ${data.subject}`, message: `${data.message.slice(0, 500)}\n\nReply: ${appUrl(`/vendor/inquiries/${t.id}`)}` }, dedupeKey: `support.vendor:${t.id}` });
    }
    return t;
  });
}

/** Who may see a ticket: its creator, the referenced vendor, or an admin. */
export async function loadTicketFor(actor: Actor | null, ticketId: string) {
  const user = requireActor(actor);
  const t = await db.supportTicket.findUnique({ where: { id: ticketId }, include: { messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } }, order: { select: { number: true } }, vendor: { select: { name: true, slug: true } } } });
  const allowed = t && (user.role === "ADMIN" || t.userId === user.userId || (user.vendorId && t.vendorId === user.vendorId));
  if (!t || !allowed) throw notFound("Ticket");
  return t;
}

export const replySchema = z.object({ body: z.string().trim().min(1).max(5000), status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]).optional() });

export async function replyToTicket(actor: Actor | null, ticketId: string, input: z.infer<typeof replySchema>) {
  const user = requireActor(actor);
  const data = replySchema.parse(input);
  const t = await loadTicketFor(user, ticketId);
  if (data.status && user.role !== "ADMIN" && !(user.vendorId && t.vendorId === user.vendorId)) throw new AppError("FORBIDDEN", "Only staff can change ticket status");
  await db.$transaction(async (tx) => {
    await tx.supportMessage.create({ data: { ticketId, authorId: user.userId, authorRole: user.role, body: data.body } });
    await tx.supportTicket.update({ where: { id: ticketId }, data: { status: data.status ?? (user.userId === t.userId ? "OPEN" : "IN_PROGRESS") } });
    if (user.userId !== t.userId) {
      await enqueue(tx, { userId: t.userId, toEmail: t.email, template: "support.reply", data: { subject: t.subject, author: user.role === "ADMIN" ? "Marketplace support" : t.vendor?.name ?? "The shop", message: data.body.slice(0, 1000), url: appUrl("/account/support") }, dedupeKey: `support.reply:${ticketId}:${Date.now()}` });
    }
    await audit(tx, user, "support.reply", "SupportTicket", ticketId);
  });
}
