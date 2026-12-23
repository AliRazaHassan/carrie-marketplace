import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor } from "@/lib/auth/actor";
import { notFound } from "@/lib/errors";
import { personName, phoneNumber } from "@/lib/contact-fields";
import { addressSchema } from "@/features/checkout/service";

export { addressSchema };

export async function saveAddress(actor: Actor | null, id: string | null, input: z.infer<typeof addressSchema> & { isDefault?: boolean }) {
  const user = requireActor(actor);
  const data = addressSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (id) {
      const a = await tx.address.findUnique({ where: { id } });
      if (!a || a.userId !== user.userId) throw notFound("Address");
    }
    const count = await tx.address.count({ where: { userId: user.userId } });
    const makeDefault = input.isDefault || count === 0;
    if (makeDefault) await tx.address.updateMany({ where: { userId: user.userId, isDefault: true }, data: { isDefault: false } });
    const payload = { ...data, line2: data.line2 ?? null, phone: data.phone ?? null, isDefault: makeDefault || undefined };
    return id ? tx.address.update({ where: { id }, data: payload }) : tx.address.create({ data: { ...payload, userId: user.userId, isDefault: makeDefault } });
  });
}

export async function deleteAddress(actor: Actor | null, id: string) {
  const user = requireActor(actor);
  const a = await db.address.findUnique({ where: { id } });
  if (!a || a.userId !== user.userId) throw notFound("Address");
  await db.address.delete({ where: { id } });
}

export async function updateProfile(actor: Actor | null, input: { name: string; phone?: string | null }) {
  const user = requireActor(actor);
  const data = z.object({ name: personName, phone: phoneNumber.nullable().optional() }).parse(input);
  return db.user.update({ where: { id: user.userId }, data });
}

export async function markNotificationsRead(actor: Actor | null) {
  const user = requireActor(actor);
  await db.notification.updateMany({ where: { userId: user.userId, readAt: null }, data: { readAt: new Date() } });
}