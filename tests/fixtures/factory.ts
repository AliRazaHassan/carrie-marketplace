import { randomUUID } from "node:crypto";
import type { Role, VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { hashPassword } from "@/lib/auth/password";
import { getSettings } from "@/features/settings/service";

const uid = () => randomUUID().slice(0, 8);

export async function resetDb() {
  const tables = await db.$queryRaw<{ name: string }[]>`
    SELECT TABLE_NAME AS name FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND TABLE_NAME <> '_prisma_migrations'`;
  if (tables.length) {
    await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
    for (const t of tables) {
      await db.$executeRawUnsafe(`TRUNCATE TABLE \`${t.name}\``);
    }
    await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  }
  await getSettings();
  await db.marketplaceSettings.update({ where: { id: 1 }, data: { requireProductModeration: false, payoutHoldDays: 0, minimumPayoutCents: 100, shippingFlatPerVendorCents: 500, freeShippingThresholdCents: 10_000, taxRateBps: 0 } });
  await db.commissionRule.create({ data: { scope: "DEFAULT", rateBps: 1000 } });
}

export async function makeUser(role: Role = "CUSTOMER", over: { email?: string; name?: string } = {}) {
  return db.user.create({ data: { email: over.email ?? `${role.toLowerCase()}-${uid()}@test.local`, name: over.name ?? `${role} ${uid()}`, role, passwordHash: await hashPassword("password-123") } });
}

export function actorOf(user: { id: string; email: string; name: string; role: Role }, vendor?: { id: string; status: VendorStatus } | null): Actor {
  return { userId: user.id, email: user.email, name: user.name, role: user.role, vendorId: vendor?.id ?? null, vendorStatus: vendor?.status ?? null };
}

export async function makeVendor(status: VendorStatus = "ACTIVE", name = `Shop ${uid()}`) {
  const owner = await makeUser("VENDOR");
  const vendor = await db.vendor.create({ data: { ownerId: owner.id, slug: `shop-${uid()}`, name, businessName: name, status, supportEmail: owner.email } });
  return { owner, vendor, actor: actorOf(owner, vendor) };
}

export async function makeCategory(name = `Cat ${uid()}`) {
  return db.category.create({ data: { name, slug: `cat-${uid()}` } });
}

export async function makeProduct(vendorId: string, categoryId: string, variants: { priceCents: number; stock: number; salePriceCents?: number | null }[] = [{ priceCents: 2000, stock: 10 }], title = `Product ${uid()}`) {
  return db.product.create({
    data: {
      vendorId,
      categoryId,
      slug: `p-${uid()}`,
      title,
      description: "A thoroughly described test product for integration testing.",
      status: "PUBLISHED",
      publishedAt: new Date(),
      images: { create: [{ url: "/uploads/seed/test.svg", alt: title }] },
      variants: { create: variants.map((v, i) => ({ sku: `SKU-${uid()}-${i}`.toUpperCase(), name: `Variant ${i + 1}`, priceCents: v.priceCents, salePriceCents: v.salePriceCents ?? null, stock: v.stock })) },
    },
    include: { variants: true },
  });
}
