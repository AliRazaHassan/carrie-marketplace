import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";

export type ParsedCatalogRow = {
  title: string;
  description?: string;
  sku?: string;
  category?: string;
  color?: string;
  size?: string;
  imageUrl?: string;
  costCents?: number;
  suggestedPriceCents?: number;
  stock?: number;
  weightGrams?: number;
  brand?: string;
  confidence: number;
  issues: string[];
};

export type ContributionMarginInput = {
  sellingPriceCents: number;
  productCostCents: number;
  paymentFeeBps: number;
  shippingSubsidyCents: number;
  packagingCents: number;
  commissionBps: number;
  returnsReserveBps: number;
};

export function contributionMargin(input: ContributionMarginInput) {
  const paymentFees = Math.round((input.sellingPriceCents * input.paymentFeeBps) / 10_000);
  const commission = Math.round((input.sellingPriceCents * input.commissionBps) / 10_000);
  const returnsReserve = Math.round((input.sellingPriceCents * input.returnsReserveBps) / 10_000);
  const grossMarginCents = input.sellingPriceCents - input.productCostCents;
  const contributionCents =
    input.sellingPriceCents -
    input.productCostCents -
    paymentFees -
    input.shippingSubsidyCents -
    input.packagingCents -
    commission -
    returnsReserve;
  return {
    grossMarginCents,
    grossMarginBps: input.sellingPriceCents ? Math.round((grossMarginCents * 10_000) / input.sellingPriceCents) : 0,
    contributionCents,
    contributionBps: input.sellingPriceCents ? Math.round((contributionCents * 10_000) / input.sellingPriceCents) : 0,
    paymentFees,
    commission,
    returnsReserve,
  };
}

function parseMoneyToCents(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : undefined;
}

/** Minimal CSV parser (quoted fields supported). XLSX/PDF require additional parsers — marked Partial. */
export function parseCsvCatalog(text: string): ParsedCatalogRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim().length);
  if (lines.length < 2) return [];
  const split = (line: string) => {
    const out: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = !q;
      } else if (ch === "," && !q) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = split(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const titleI = idx(["title", "name", "product", "product_name", "product_title"]);
  if (titleI < 0) throw new AppError("VALIDATION_FAILED", "CSV must include a title/name column");

  const rows: ParsedCatalogRow[] = [];
  for (const line of lines.slice(1)) {
    const cols = split(line);
    if (!cols[titleI]) continue;
    const get = (names: string[]) => {
      const i = idx(names);
      return i >= 0 ? cols[i] : undefined;
    };
    const issues: string[] = [];
    const title = cols[titleI];
    const imageUrl = get(["image", "image_url", "imageurl"]);
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) issues.push("Invalid image URL");
    const costRaw = get(["cost", "wholesale", "supplier_price", "cost_price"]);
    const priceRaw = get(["price", "retail", "selling_price", "msrp"]);
    const costCents = parseMoneyToCents(costRaw);
    const suggestedPriceCents = parseMoneyToCents(priceRaw);
    if (costRaw && costCents === undefined) issues.push("Invalid cost in USD");
    if (priceRaw && suggestedPriceCents === undefined) issues.push("Invalid selling price in USD");
    if (suggestedPriceCents != null && costCents != null && suggestedPriceCents < costCents) {
      issues.push("Selling price below cost");
    }
    const stockRaw = get(["stock", "qty", "quantity", "inventory"]);
    const stock = stockRaw != null && stockRaw !== "" ? Number(stockRaw) : undefined;
    if (stock != null && (!Number.isFinite(stock) || stock < 0)) issues.push("Invalid stock");
    if (!get(["description", "body", "details"])) issues.push("Missing description");

    rows.push({
      title,
      description: get(["description", "body", "details"]),
      sku: get(["sku", "item_sku", "id"]),
      category: get(["category", "product_category"]),
      color: get(["color", "colour"]),
      size: get(["size"]),
      imageUrl,
      costCents,
      suggestedPriceCents,
      stock: stock != null && Number.isFinite(stock) ? Math.floor(stock) : undefined,
      weightGrams: (() => {
        const w = get(["weight", "weight_g", "weight_grams"]);
        return w ? Number(w) : undefined;
      })(),
      brand: get(["brand"]),
      confidence: Math.max(0.2, 1 - issues.length * 0.15),
      issues,
    });
  }
  return rows;
}

export const catalogUploadSchema = z.object({
  leadId: z.string().min(1).optional(),
  vendorId: z.string().min(1).optional(),
  sourceFormat: z.enum(["CSV", "XLSX", "PDF", "JSON", "MANUAL"]).default("CSV"),
  fileName: z.string().max(200).optional(),
  csvText: z.string().min(1).max(2_000_000).optional(),
  permissionGranted: z.boolean(),
});

export async function createCatalogImport(actor: Actor | null, input: z.infer<typeof catalogUploadSchema>) {
  const admin = requireAdmin(actor);
  const data = catalogUploadSchema.parse(input);
  if (!data.permissionGranted) {
    throw new AppError("FORBIDDEN", "Seller/supplier permission is required before importing catalog content or images");
  }
  if (data.sourceFormat !== "CSV") {
    const row = await db.catalogImport.create({
      data: {
        leadId: data.leadId,
        vendorRef: data.vendorId,
        status: "FAILED",
        sourceFormat: data.sourceFormat,
        fileName: data.fileName,
        permissionGranted: true,
        error: `${data.sourceFormat} parsing is scaffolded but not fully implemented in this release. Use CSV.`,
        createdById: admin.userId,
      },
    });
    return row;
  }
  if (!data.csvText) throw new AppError("VALIDATION_FAILED", "csvText is required for CSV imports");

  let parsed: ParsedCatalogRow[] = [];
  let issues: { row: number; issues: string[] }[] = [];
  try {
    parsed = parseCsvCatalog(data.csvText);
    issues = parsed.map((r, i) => ({ row: i + 2, issues: r.issues })).filter((x) => x.issues.length);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Parse failed";
    return db.catalogImport.create({
      data: {
        leadId: data.leadId,
        vendorRef: data.vendorId,
        status: "FAILED",
        sourceFormat: "CSV",
        fileName: data.fileName,
        permissionGranted: true,
        error: message,
        createdById: admin.userId,
      },
    });
  }

  const restricted = parsed.filter((p) => /weapon|firearm|tobacco|vape|cannabis|prescription/i.test(`${p.title} ${p.description ?? ""}`));
  if (restricted.length) {
    for (const r of restricted) r.issues.push("Possible restricted product — human review required");
  }

  issues = parsed.map((r, i) => ({ row: i + 2, issues: r.issues })).filter(x => x.issues.length);
  const row = await db.catalogImport.create({
    data: {
      leadId: data.leadId,
      vendorRef: data.vendorId,
      status: "NEEDS_REVIEW",
      sourceFormat: "CSV",
      fileName: data.fileName ?? "catalog.csv",
      rawRowCount: parsed.length,
      parsedJson: parsed as unknown as Prisma.InputJsonValue,
      issuesJson: issues as unknown as Prisma.InputJsonValue,
      permissionGranted: true,
      createdById: admin.userId,
    },
  });

  if (data.leadId) {
    await db.vendorLead.updateMany({
      where: { id: data.leadId, status: "CATALOG_REQUESTED" },
      data: { status: "CATALOG_RECEIVED" },
    });
    await db.outreachActivity.create({
      data: {
        leadId: data.leadId,
        type: "CATALOG_RECEIVED",
        body: `Catalog import ${row.id} uploaded (${parsed.length} rows) — awaiting review`,
        createdById: admin.userId,
      },
    });
  }

  await audit(db, admin, "acquisition.catalog_upload", "CatalogImport", row.id, { rows: parsed.length });
  return row;
}

export async function reviewCatalogImport(
  actor: Actor | null,
  id: string,
  action: "approve" | "reject",
  note?: string,
) {
  const admin = requireAdmin(actor);
  const row = await db.catalogImport.findUnique({ where: { id } });
  if (!row) throw notFound("Catalog import");
  if (row.status !== "NEEDS_REVIEW") throw new AppError("CONFLICT", "Import is not awaiting review");
  if (action === "reject") {
    const updated = await db.catalogImport.update({
      where: { id },
      data: { status: "REJECTED", reviewedById: admin.userId, reviewedAt: new Date(), error: note ?? "Rejected by admin" },
    });
    await audit(db, admin, "acquisition.catalog_reject", "CatalogImport", id);
    return updated;
  }
  if (!row.permissionGranted || !row.rawRowCount || (Array.isArray(row.issuesJson) && row.issuesJson.length))
    throw new AppError("CONFLICT", "Resolve row issues and re-import a corrected, permitted catalog before approval");
  const updated = await db.catalogImport.update({
    where: { id },
    data: { status: "APPROVED", reviewedById: admin.userId, reviewedAt: new Date() },
  });
  await audit(db, admin, "acquisition.catalog_approve", "CatalogImport", id);
  return updated;
}

export async function listCatalogImports(actor: Actor | null) {
  requireAdmin(actor);
  return db.catalogImport.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
}
