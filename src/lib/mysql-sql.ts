import type { Tx } from "@/lib/db";

/** Atomically adjust stock; returns new stock or null if the WHERE clause matched no row. */
export async function adjustVariantStock(
  tx: Tx,
  variantId: string,
  delta: number,
  opts?: { requireStockAtLeast?: number },
): Promise<number | null> {
  const min = opts?.requireStockAtLeast;
  const affected =
    min != null
      ? await tx.$executeRaw`
          UPDATE ProductVariant
          SET stock = stock - ${min}, updatedAt = NOW(3)
          WHERE id = ${variantId} AND stock >= ${min}`
      : await tx.$executeRaw`
          UPDATE ProductVariant
          SET stock = stock + ${delta}, updatedAt = NOW(3)
          WHERE id = ${variantId} AND stock + ${delta} >= 0`;
  if (Number(affected) === 0) return null;
  const row = await tx.productVariant.findUnique({ where: { id: variantId }, select: { stock: true } });
  return row?.stock ?? null;
}

export async function lockRowById(tx: Tx, table: "Order" | "Vendor" | "ProductVariant", id: string) {
  if (table === "Order") {
    await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${id} FOR UPDATE`;
  } else if (table === "Vendor") {
    await tx.$queryRaw`SELECT id FROM Vendor WHERE id = ${id} FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT id FROM ProductVariant WHERE id = ${id} FOR UPDATE`;
  }
}
