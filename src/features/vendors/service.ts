import type { VendorStatus } from "@prisma/client";
import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin, requireVendorAccount } from "@/lib/auth/actor";
import { hashPassword } from "@/lib/auth/password";
import { createSession, destroyAllSessionsForUser } from "@/lib/auth/sessions";
import { hashToken } from "@/lib/auth/tokens";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { slugify, uniqueSlug } from "@/lib/slug";
import { emailSchema, passwordSchema } from "@/features/auth/service";
import { appUrl, enqueue, notifyAdmins } from "@/features/notifications/service";
import { canTransitionVendor } from "./lifecycle";

const urlSchema = z
  .string()
  .trim()
  .url("Enter a full URL starting with https://")
  .max(300)
  .refine((u) => /^https?:\/\//i.test(u), "URL must start with http:// or https://");

export const vendorApplicationSchema = z.object({
  // Account (omitted when an already signed-in customer applies)
  name: z.string().trim().min(2).max(80).optional(),
  email: emailSchema.optional(),
  password: passwordSchema.optional(),
  // Store
  storeName: z.string().trim().min(2, "Enter your store name").max(60),
  businessName: z.string().trim().min(2, "Enter your legal or trading business name").max(120),
  businessType: z.enum(["individual", "sole_proprietor", "partnership", "company", "nonprofit"]),
  country: z.string().trim().length(2, "Use a 2-letter country code").toUpperCase(),
  region: z.string().trim().max(80).optional(),
  supportEmail: emailSchema,
  websiteUrl: urlSchema.optional().or(z.literal("").transform(() => undefined)),
  productCategories: z.array(z.string().trim().min(2).max(60)).min(1, "Choose at least one category").max(10),
  productSummary: z.string().trim().min(30, "Tell us a little more about what you sell (30+ characters)").max(2000),
  estimatedSkuCount: z.number().int().min(1).max(100_000).optional(),
  fulfillmentMethod: z.enum(["self_ship", "local_pickup", "third_party"]).optional(),
  agreeToTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the vendor terms" }) }),
  inviteToken: z.string().max(200).optional(),
});

export type VendorApplicationInput = z.infer<typeof vendorApplicationSchema>;

export async function applyAsVendor(actor: Actor | null, input: VendorApplicationInput, meta: { ip?: string; userAgent?: string | null } = {}) {
  const data = vendorApplicationSchema.parse(input);
  if (actor && actor.role !== "CUSTOMER") throw new AppError("CONFLICT", actor.role === "VENDOR" ? "You already have a vendor account" : "Admins cannot apply as vendors");
  if (!actor && (!data.name || !data.email || !data.password)) throw new AppError("VALIDATION_FAILED", "Name, email and password are required to create your vendor account");

  const slug = await uniqueSlug(data.storeName, async (s) => !!(await db.vendor.findUnique({ where: { slug: s }, select: { id: true } })));
  const passwordHash = actor ? null : await hashPassword(data.password!);

  try {
    const result = await db.$transaction(async (tx) => {
      const user = actor
        ? await tx.user.update({ where: { id: actor.userId }, data: { role: "VENDOR" } })
        : await tx.user.create({ data: { email: data.email!, name: data.name!, passwordHash: passwordHash!, role: "VENDOR" } });

      const vendor = await tx.vendor.create({
        data: {
          ownerId: user.id,
          slug,
          name: data.storeName,
          businessName: data.businessName,
          businessType: data.businessType,
          country: data.country,
          region: data.region,
          supportEmail: data.supportEmail,
          websiteUrl: data.websiteUrl,
          status: "APPLIED",
          application: {
            create: {
              productCategories: data.productCategories,
              productSummary: data.productSummary,
              estimatedSkuCount: data.estimatedSkuCount,
              fulfillmentMethod: data.fulfillmentMethod,
              websiteUrl: data.websiteUrl,
              agreeToTerms: data.agreeToTerms,
            },
          },
        },
      });

      if (data.inviteToken) {
        const invite = await tx.vendorInvite.findUnique({ where: { tokenHash: hashToken(data.inviteToken) } });
        if (invite && !invite.usedAt && invite.expiresAt > new Date()) {
          await tx.vendorInvite.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
          if (invite.leadId) {
            await tx.vendorLead.update({ where: { id: invite.leadId }, data: { status: "ONBOARDING", convertedVendorId: vendor.id } });
            await tx.outreachActivity.create({ data: { leadId: invite.leadId, type: "APPLIED", body: `Applied as vendor "${vendor.name}" via invite link` } });
            const existingOnboarding = await tx.vendorOnboarding.findUnique({ where: { leadId: invite.leadId } });
            if (!existingOnboarding) {
              await tx.vendorOnboarding.create({
                data: {
                  leadId: invite.leadId,
                  vendorId: vendor.id,
                  checklistJson: [
                    { key: "ACCOUNT_CREATED", done: true, at: new Date().toISOString() },
                    { key: "EMAIL_VERIFIED", done: false },
                    { key: "BUSINESS_IDENTITY_REVIEWED", done: false },
                    { key: "BUSINESS_INFO_COMPLETED", done: false },
                    { key: "SELLER_AGREEMENT_ACCEPTED", done: true, at: new Date().toISOString(), note: "Accepted on application form" },
                    { key: "PAYOUT_CONFIGURED", done: false },
                    { key: "FULFILLMENT_SETTINGS", done: false },
                    { key: "RETURN_POLICY_ACCEPTED", done: false },
                    { key: "CATALOG_IMPORTED", done: false },
                    { key: "PRODUCTS_REVIEWED", done: false },
                    { key: "TEST_ORDER", done: false },
                    { key: "VENDOR_ACTIVATED", done: false },
                  ],
                  currentStep: "BUSINESS_IDENTITY_REVIEWED",
                },
              });
            } else {
              await tx.vendorOnboarding.update({ where: { leadId: invite.leadId }, data: { vendorId: vendor.id } });
            }
          }
        }
      }

      await enqueue(tx, { userId: user.id, toEmail: user.email, template: "vendor.applied", data: { name: user.name, store: vendor.name }, dedupeKey: `vendor.applied:${vendor.id}` });
      await notifyAdmins(tx, "admin.vendor_applied", { store: vendor.name, url: appUrl(`/admin/vendors/${vendor.id}`) }, `admin.vendor_applied:${vendor.id}`);
      await audit(tx, { userId: user.id, role: "VENDOR" }, "vendor.apply", "Vendor", vendor.id, { slug }, meta.ip);
      return { user, vendor };
    });
    if (actor) await destroyAllSessionsForUser(actor.userId);
    const session = await createSession(result.user.id, meta);
    return { ...result, session };
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "An account with this email already exists. Sign in first, then apply.");
    throw err;
  }
}

export const vendorStatusChangeSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED", "ACTIVE", "SUSPENDED"]),
  reason: z.string().trim().max(1000).optional(),
});

export async function changeVendorStatus(actor: Actor | null, vendorId: string, input: z.infer<typeof vendorStatusChangeSchema>, ip?: string) {
  const admin = requireAdmin(actor);
  const { status: to, reason } = vendorStatusChangeSchema.parse(input);
  if ((to === "REJECTED" || to === "SUSPENDED") && !reason) throw new AppError("VALIDATION_FAILED", "A reason is required to reject or suspend a vendor");

  return db.$transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, include: { owner: true } });
    if (!vendor) throw notFound("Vendor");
    const from = vendor.status;
    if (!canTransitionVendor(from, to)) throw new AppError("CONFLICT", `Cannot change vendor status from ${from} to ${to}`);

    const now = new Date();
    const updated = await tx.vendor.updateMany({
      where: { id: vendorId, status: from },
      data: {
        status: to,
        statusReason: reason ?? null,
        approvedAt: to === "APPROVED" ? now : undefined,
        suspendedAt: to === "SUSPENDED" ? now : to === "ACTIVE" ? null : undefined,
      },
    });
    if (updated.count !== 1) throw new AppError("CONFLICT", "Vendor status changed concurrently. Refresh and try again.");

    if (to === "APPROVED" || to === "REJECTED" || to === "UNDER_REVIEW") {
      await tx.vendorApplication.updateMany({ where: { vendorId }, data: { reviewNotes: reason ?? null, reviewedById: admin.userId, reviewedAt: now } });
    }

    const base = { name: vendor.owner.name, store: vendor.name, reason: reason ?? null };
    const key = `${vendorId}:${to}:${now.getTime()}`;
    if (to === "APPROVED") await enqueue(tx, { userId: vendor.ownerId, toEmail: vendor.owner.email, template: "vendor.approved", data: { ...base, url: appUrl("/vendor") }, dedupeKey: `vendor.approved:${key}` });
    if (to === "REJECTED") await enqueue(tx, { userId: vendor.ownerId, toEmail: vendor.owner.email, template: "vendor.rejected", data: base, dedupeKey: `vendor.rejected:${key}` });
    if (to === "SUSPENDED") await enqueue(tx, { userId: vendor.ownerId, toEmail: vendor.owner.email, template: "vendor.suspended", data: base, dedupeKey: `vendor.suspended:${key}` });
    if (to === "ACTIVE" && from === "SUSPENDED") await enqueue(tx, { userId: vendor.ownerId, toEmail: vendor.owner.email, template: "vendor.reinstated", data: base, dedupeKey: `vendor.reinstated:${key}` });

    await audit(tx, admin, "vendor.status_change", "Vendor", vendorId, { from, to, reason: reason ?? null }, ip);
    return { from, to };
  });
}

export const vendorProfileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  tagline: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  supportEmail: emailSchema,
  websiteUrl: urlSchema.nullable().optional().or(z.literal("").transform(() => null)),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  bannerUrl: z.string().trim().max(500).nullable().optional(),
  socialLinks: z
    .object({ instagram: urlSchema.optional(), facebook: urlSchema.optional(), tiktok: urlSchema.optional(), x: urlSchema.optional() })
    .partial()
    .default({}),
});

/** Vendors may edit their storefront; the slug stays stable once created. */
export async function updateVendorProfile(actor: Actor | null, input: z.infer<typeof vendorProfileSchema>) {
  const v = requireVendorAccount(actor);
  if (v.vendorStatus === "SUSPENDED") throw new AppError("FORBIDDEN", "Suspended stores cannot be edited");
  const data = vendorProfileSchema.parse(input);
  for (const url of [data.logoUrl, data.bannerUrl]) {
    if (
      url &&
      !url.startsWith(`/uploads/vendors/${v.vendorId}/`) &&
      !url.startsWith("/uploads/seed/") &&
      !url.startsWith("/demo/") &&
      !/^https:\/\//.test(url)
    ) {
      throw new AppError("VALIDATION_FAILED", "Images must be uploaded by your store or be https URLs");
    }
  }
  const updated = await db.vendor.update({ where: { id: v.vendorId }, data: { ...data, socialLinks: data.socialLinks } });
  await audit(db, v, "vendor.profile_update", "Vendor", v.vendorId, { fields: Object.keys(data) });
  return updated;
}

export async function setVendorCommissionOverride(actor: Actor | null, vendorId: string, rateBps: number | null, note?: string) {
  const admin = requireAdmin(actor);
  if (rateBps !== null && (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000)) throw new AppError("VALIDATION_FAILED", "Commission must be 0–100%");
  await db.$transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
    if (!vendor) throw notFound("Vendor");
    await tx.commissionRule.updateMany({ where: { scope: "VENDOR", vendorId, isActive: true }, data: { isActive: false } });
    if (rateBps !== null) await tx.commissionRule.create({ data: { scope: "VENDOR", vendorId, rateBps, note } });
    await audit(tx, admin, "commission.vendor_override", "Vendor", vendorId, { rateBps, note: note ?? null });
  });
}

export function vendorSlugPreview(name: string) {
  return slugify(name);
}

export const OPERATING_STATUSES: VendorStatus[] = ["APPROVED", "ACTIVE"];
