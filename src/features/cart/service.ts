import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { MAX_LINE_QTY } from "@/lib/commerce";
import { effectivePrice, priceOrder } from "@/features/checkout/pricing";
import { getSettings } from "@/features/settings/service";

export const CART_COOKIE = "mp_cart";
export { MAX_LINE_QTY };

export type CartOwner = { userId: string } | { guestToken: string };

export const addItemSchema = z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(MAX_LINE_QTY).default(1) });
export const updateItemSchema = z.object({ quantity: z.number().int().min(1).max(MAX_LINE_QTY) });

function ownerWhere(owner: CartOwner) {
  return "userId" in owner ? { userId: owner.userId } : { guestToken: owner.guestToken };
}

export async function findCart(owner: CartOwner) {
  return db.cart.findFirst({ where: ownerWhere(owner) });
}

export async function getOrCreateCart(owner: CartOwner) {
  const existing = await findCart(owner);
  if (existing) return existing;
  try {
    return await db.cart.create({ data: ownerWhere(owner) });
  } catch {
    return db.cart.findFirstOrThrow({ where: ownerWhere(owner) });
  }
}

async function loadPurchasableVariant(variantId: string) {
  const variant = await db.productVariant.findUnique({
    where: { id: variantId },
    include: { product: { select: { status: true, title: true, vendor: { select: { status: true } }, category: { select: { isActive: true } } } } },
  });
  if (!variant || !variant.isActive || variant.product.status !== "PUBLISHED" || !["APPROVED", "ACTIVE"].includes(variant.product.vendor.status) || !variant.product.category.isActive) {
    throw new AppError("NOT_FOUND", "This product is no longer available");
  }
  return variant;
}

export async function addToCart(owner: CartOwner, input: z.infer<typeof addItemSchema>) {
  const { variantId, quantity } = addItemSchema.parse(input);
  const variant = await loadPurchasableVariant(variantId);
  const cart = await getOrCreateCart(owner);
  const existing = await db.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId } } });
  const nextQty = Math.min(MAX_LINE_QTY, (existing?.quantity ?? 0) + quantity);
  if (variant.stock <= 0) throw new AppError("OUT_OF_STOCK", `${variant.product.title} is out of stock`);
  if (nextQty > variant.stock) throw new AppError("OUT_OF_STOCK", `Only ${variant.stock} left of ${variant.product.title} (${variant.name})`, { available: variant.stock });
  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    update: { quantity: nextQty },
    create: { cartId: cart.id, variantId, quantity: nextQty },
  });
  await db.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return getCartView(owner);
}

async function ownedItem(owner: CartOwner, itemId: string) {
  const item = await db.cartItem.findUnique({ where: { id: itemId }, include: { cart: true } });
  const ok = item && ("userId" in owner ? item.cart.userId === owner.userId : item.cart.guestToken === owner.guestToken);
  if (!item || !ok) throw notFound("Cart item");
  return item;
}

export async function updateCartItem(owner: CartOwner, itemId: string, input: z.infer<typeof updateItemSchema>) {
  const { quantity } = updateItemSchema.parse(input);
  const item = await ownedItem(owner, itemId);
  const variant = await loadPurchasableVariant(item.variantId);
  if (quantity > variant.stock) throw new AppError("OUT_OF_STOCK", `Only ${variant.stock} available`, { available: variant.stock });
  await db.cartItem.update({ where: { id: item.id }, data: { quantity } });
  return getCartView(owner);
}

export async function removeCartItem(owner: CartOwner, itemId: string) {
  const item = await ownedItem(owner, itemId);
  await db.cartItem.delete({ where: { id: item.id } });
  return getCartView(owner);
}

/** Moves a guest cart into the user's cart after sign-in (quantities capped by stock). */
export async function mergeGuestCart(guestToken: string, userId: string) {
  const guest = await db.cart.findUnique({ where: { guestToken }, include: { items: { include: { variant: true } } } });
  if (!guest || guest.items.length === 0) return;
  const target = await getOrCreateCart({ userId });
  for (const it of guest.items) {
    const current = await db.cartItem.findUnique({ where: { cartId_variantId: { cartId: target.id, variantId: it.variantId } } });
    const qty = Math.min(MAX_LINE_QTY, Math.max(1, Math.min(it.variant.stock, (current?.quantity ?? 0) + it.quantity)));
    await db.cartItem.upsert({ where: { cartId_variantId: { cartId: target.id, variantId: it.variantId } }, update: { quantity: qty }, create: { cartId: target.id, variantId: it.variantId, quantity: qty } });
  }
  await db.cart.delete({ where: { id: guest.id } });
}

export type CartLineView = {
  id: string;
  variantId: string;
  productSlug: string;
  title: string;
  variantName: string;
  imageUrl: string | null;
  unitPriceCents: number;
  regularPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: number;
  available: boolean;
  issue: string | null;
};

export type CartView = {
  id: string | null;
  groups: { vendorId: string; vendorName: string; vendorSlug: string; lines: CartLineView[]; subtotalCents: number; shippingCents: number }[];
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  hasIssues: boolean;
};

export async function getCartView(owner: CartOwner | null): Promise<CartView> {
  const settings = await getSettings();
  const empty: CartView = { id: null, groups: [], itemCount: 0, subtotalCents: 0, shippingCents: 0, taxCents: 0, totalCents: 0, currency: settings.currency, hasIssues: false };
  if (!owner) return empty;
  const cart = await db.cart.findFirst({
    where: ownerWhere(owner),
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          variant: {
            include: {
              images: { orderBy: { sortOrder: "asc" }, take: 1 },
              product: { include: { vendor: true, category: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } } },
            },
          },
        },
      },
    },
  });
  if (!cart) return empty;

  const groupsMap = new Map<string, CartView["groups"][number]>();
  const priceable: Parameters<typeof priceOrder>[0] = [];
  for (const it of cart.items) {
    const v = it.variant;
    const p = v.product;
    const purchasable = v.isActive && p.status === "PUBLISHED" && ["APPROVED", "ACTIVE"].includes(p.vendor.status) && p.category.isActive;
    const unit = effectivePrice(v);
    let issue: string | null = null;
    if (!purchasable) issue = "No longer available";
    else if (v.stock <= 0) issue = "Out of stock";
    else if (it.quantity > v.stock) issue = `Only ${v.stock} left`;
    const line: CartLineView = {
      id: it.id,
      variantId: v.id,
      productSlug: p.slug,
      title: p.title,
      variantName: v.name,
      imageUrl: v.images[0]?.url ?? p.images[0]?.url ?? null,
      unitPriceCents: unit,
      regularPriceCents: v.priceCents,
      quantity: it.quantity,
      lineTotalCents: unit * it.quantity,
      stock: v.stock,
      available: issue === null,
      issue,
    };
    const g = groupsMap.get(p.vendorId) ?? { vendorId: p.vendorId, vendorName: p.vendor.name, vendorSlug: p.vendor.slug, lines: [], subtotalCents: 0, shippingCents: 0 };
    g.lines.push(line);
    groupsMap.set(p.vendorId, g);
    if (issue === null) priceable.push({ variantId: v.id, productId: p.id, vendorId: p.vendorId, categoryId: p.categoryId, unitPriceCents: unit, quantity: it.quantity, commissionRateBps: 0 });
  }
  const groups = [...groupsMap.values()];
  const totals = priceable.length
    ? priceOrder(priceable, { shippingFlatPerVendorCents: settings.shippingFlatPerVendorCents, freeShippingThresholdCents: settings.freeShippingThresholdCents, taxRateBps: settings.taxRateBps })
    : null;
  for (const g of groups) {
    const pg = totals?.groups.find((x) => x.vendorId === g.vendorId);
    g.subtotalCents = pg?.subtotalCents ?? 0;
    g.shippingCents = pg?.shippingCents ?? 0;
  }
  return {
    id: cart.id,
    groups,
    itemCount: cart.items.reduce((s, i) => s + i.quantity, 0),
    subtotalCents: totals?.subtotalCents ?? 0,
    shippingCents: totals?.shippingCents ?? 0,
    taxCents: totals?.taxCents ?? 0,
    totalCents: totals?.totalCents ?? 0,
    currency: settings.currency,
    hasIssues: groups.some((g) => g.lines.some((l) => !l.available)),
  };
}
