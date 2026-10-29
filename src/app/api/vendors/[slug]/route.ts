import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { notFound } from "@/lib/errors";

export const GET = api<{ slug: string }>(async ({ params }) => {
  const v = await db.vendor.findFirst({ where: { slug: params.slug, status: { in: ["APPROVED", "ACTIVE"] } }, select: { name: true, slug: true, tagline: true, description: true, logoUrl: true, bannerUrl: true, supportEmail: true, websiteUrl: true, socialLinks: true } });
  if (!v) throw notFound("Store");
  return { vendor: v };
});
