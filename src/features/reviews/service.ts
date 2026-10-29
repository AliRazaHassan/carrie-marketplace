import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor, requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";

export const reviewSchema = z.object({
  orderItemId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2, "Add a short title").max(100),
  body: z.string().trim().min(10, "Tell others a bit more (10+ characters)").max(3000),
});

/** Verified-purchase reviews: only for delivered (or shipped) items the reviewer bought and did not fully refund. */
export async function createReview(actor: Actor | null, input: z.infer<typeof reviewSchema>) {
  const user = requireActor(actor);
  const data = reviewSchema.parse(input);
  const item = await db.orderItem.findUnique({ where: { id: data.orderItemId }, include: { order: true, vendorOrder: true } });
  if (!item || item.order.customerId !== user.userId) throw notFound("Order item");
  if (!["SHIPPED", "DELIVERED"].includes(item.vendorOrder.status)) throw new AppError("CONFLICT", "You can review an item once it has shipped");
  if (item.refundedQuantity >= item.quantity) throw new AppError("CONFLICT", "Refunded items cannot be reviewed");
  try {
    const review = await db.review.create({ data: { productId: item.productId, userId: user.userId, orderItemId: item.id, ...{ rating: data.rating, title: data.title, body: data.body } } });
    await audit(db, user, "review.create", "Review", review.id);
    return review;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "You already reviewed this purchase");
    throw err;
  }
}

export async function moderateReview(actor: Actor | null, reviewId: string, status: "PUBLISHED" | "HIDDEN") {
  const admin = requireAdmin(actor);
  const r = await db.review.findUnique({ where: { id: reviewId } });
  if (!r) throw notFound("Review");
  await db.review.update({ where: { id: reviewId }, data: { status } });
  await audit(db, admin, "review.moderate", "Review", reviewId, { status });
}
