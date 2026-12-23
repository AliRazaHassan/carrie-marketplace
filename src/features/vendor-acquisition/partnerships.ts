import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";

export const supplierSchema = z.object({
  contractAccepted: z.boolean().optional(),
  pricingAgreementJson: z.record(z.string(), z.unknown()).optional(),
  minimumMarginBps: z.number().int().min(0).max(10_000).nullable().optional(),
  orderAcceptHours: z.number().int().min(1).max(720).nullable().optional(),
  shippingCostPolicy: z.string().trim().max(2000).nullable().optional(),
  handlingTimeHours: z.number().int().min(1).max(720).nullable().optional(),
  inventoryUpdateHours: z.number().int().min(1).max(720).nullable().optional(),
  returnPolicy: z.string().trim().max(4000).nullable().optional(),
  cancellationPolicy: z.string().trim().max(4000).nullable().optional(),
  damageResponsibility: z.string().trim().max(2000).nullable().optional(),
  refundAllocation: z.string().trim().max(2000).nullable().optional(),
  outOfStockPolicy: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["DRAFT", "PENDING_SIGNATURE", "ACTIVE", "SUSPENDED"]).optional(),
});

export async function upsertSupplierPartnership(actor: Actor | null, leadId: string, input: z.infer<typeof supplierSchema>) {
  const admin = requireAdmin(actor);
  const data = supplierSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");

  if (data.status === "ACTIVE" && !data.contractAccepted && !(await db.supplierPartnership.findUnique({ where: { leadId } }))?.contractAccepted) {
    throw new AppError("FORBIDDEN", "Supplier contract must be accepted before activation");
  }

  const row = await db.supplierPartnership.upsert({
    where: { leadId },
    create: {
      leadId,
      vendorRef: lead.convertedVendorRef,
      contractAccepted: data.contractAccepted ?? false,
      pricingAgreementJson: (data.pricingAgreementJson ?? {}) as Prisma.InputJsonValue,
      minimumMarginBps: data.minimumMarginBps ?? undefined,
      orderAcceptHours: data.orderAcceptHours ?? undefined,
      shippingCostPolicy: data.shippingCostPolicy ?? undefined,
      handlingTimeHours: data.handlingTimeHours ?? undefined,
      inventoryUpdateHours: data.inventoryUpdateHours ?? undefined,
      returnPolicy: data.returnPolicy ?? undefined,
      cancellationPolicy: data.cancellationPolicy ?? undefined,
      damageResponsibility: data.damageResponsibility ?? undefined,
      refundAllocation: data.refundAllocation ?? undefined,
      outOfStockPolicy: data.outOfStockPolicy ?? undefined,
      status: data.status ?? "DRAFT",
    },
    update: {
      contractAccepted: data.contractAccepted,
      pricingAgreementJson: data.pricingAgreementJson as Prisma.InputJsonValue | undefined,
      minimumMarginBps: data.minimumMarginBps === undefined ? undefined : data.minimumMarginBps,
      orderAcceptHours: data.orderAcceptHours === undefined ? undefined : data.orderAcceptHours,
      shippingCostPolicy: data.shippingCostPolicy === undefined ? undefined : data.shippingCostPolicy,
      handlingTimeHours: data.handlingTimeHours === undefined ? undefined : data.handlingTimeHours,
      inventoryUpdateHours: data.inventoryUpdateHours === undefined ? undefined : data.inventoryUpdateHours,
      returnPolicy: data.returnPolicy === undefined ? undefined : data.returnPolicy,
      cancellationPolicy: data.cancellationPolicy === undefined ? undefined : data.cancellationPolicy,
      damageResponsibility: data.damageResponsibility === undefined ? undefined : data.damageResponsibility,
      refundAllocation: data.refundAllocation === undefined ? undefined : data.refundAllocation,
      outOfStockPolicy: data.outOfStockPolicy === undefined ? undefined : data.outOfStockPolicy,
      status: data.status,
    },
  });

  await db.vendorLead.update({
    where: { id: leadId },
    data: { partnershipModel: "SUPPLIER_FULFILLED" },
  });
  await audit(db, admin, "acquisition.supplier_upsert", "SupplierPartnership", row.id);
  return row;
}

export async function listSupplierPartnerships(actor: Actor | null) {
  requireAdmin(actor);
  return db.supplierPartnership.findMany({
    orderBy: { updatedAt: "desc" },
    include: { lead: { select: { id: true, businessName: true, status: true } } },
  });
}
