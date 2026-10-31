import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { formatMoney } from "@/lib/money";
import { getPublicProduct, searchProducts } from "@/features/catalog/service";
import { effectivePrice } from "@/features/checkout/pricing";
import { ORDER_STATUS_LABEL, VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import type { ToolDef } from "@/lib/ai/openai";

export type ProductRef = {
  id: string;
  slug: string;
  title: string;
  vendorName: string;
  priceCents: number;
  inStock: boolean;
  imageUrl: string | null;
  url: string;
  rating?: number | null;
  onSale?: boolean;
  fromPrice?: string;
};

export const TOOL_DEFS: ToolDef[] = [
  {
    type: "function",
    function: {
      name: "search_products",
      description: "Search the live marketplace catalog. Use for any product discovery request. Prices are in cents.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Keywords, e.g. 'candle', 'kitchen gift'. Empty for browse." },
          category: { type: "string", description: "Category slug from list_categories" },
          min_price_cents: { type: "integer" },
          max_price_cents: { type: "integer" },
          in_stock_only: { type: "boolean" },
          sort: { type: "string", enum: ["relevance", "price_asc", "price_desc", "newest", "rating"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_product_details",
      description: "Get full details, variants (sizes/colors), prices and stock for one product by slug.",
      parameters: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
    },
  },
  { type: "function", function: { name: "list_categories", description: "List active product categories with slugs.", parameters: { type: "object", properties: {} } } },
  {
    type: "function",
    function: {
      name: "get_my_orders",
      description: "Get the signed-in customer's recent orders and shipment status. Only works when the customer is signed in.",
      parameters: { type: "object", properties: { order_number: { type: "string", description: "Optional order number like MP-XXXXXXXX" } } },
    },
  },
];

const searchArgs = z.object({
  query: z.string().max(100).optional(),
  category: z.string().max(80).optional(),
  min_price_cents: z.number().int().min(0).optional(),
  max_price_cents: z.number().int().min(0).optional(),
  in_stock_only: z.boolean().optional(),
  sort: z.enum(["relevance", "price_asc", "price_desc", "newest", "rating"]).optional(),
});

export type ToolContext = { actor: Actor | null; currency: string; seen: Map<string, ProductRef> };

export async function runTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<unknown> {
  switch (name) {
    case "search_products": {
      const a = searchArgs.parse(rawArgs ?? {});
      let res = await searchProducts({ q: a.query || undefined, category: a.category, minPrice: a.min_price_cents, maxPrice: a.max_price_cents, inStock: a.in_stock_only ?? true, sort: a.sort, pageSize: 8 });
      // Fall back to individual keywords when a multi-word query matches nothing.
      if (res.items.length === 0 && a.query && a.query.trim().includes(" ")) {
        const words = a.query.split(/\s+/).filter((w) => w.length > 3);
        for (const w of words) {
          res = await searchProducts({ q: w, category: a.category, minPrice: a.min_price_cents, maxPrice: a.max_price_cents, inStock: a.in_stock_only ?? true, sort: a.sort, pageSize: 8 });
          if (res.items.length) break;
        }
      }
      const items = res.items.map((p) => {
        const fromPrice = formatMoney(p.minPriceCents, ctx.currency);
        const ref: ProductRef = {
          id: p.id,
          slug: p.slug,
          title: p.title,
          vendorName: p.vendorName,
          priceCents: p.minPriceCents,
          inStock: p.totalStock > 0,
          imageUrl: p.imageUrl,
          url: `/products/${p.slug}`,
          rating: p.rating,
          onSale: p.onSale,
          fromPrice,
        };
        ctx.seen.set(p.slug, ref);
        return {
          slug: p.slug,
          title: p.title,
          vendor: p.vendorName,
          category: p.categoryName,
          from_price: fromPrice,
          price_cents: p.minPriceCents,
          on_sale: p.onSale,
          in_stock: p.totalStock > 0,
          rating: p.rating,
          url: ref.url,
          sales_note: p.onSale ? "on sale" : p.rating != null && p.rating >= 4.5 ? "top rated" : p.rating != null ? "well reviewed" : "indie listing",
        };
      });
      return { total: res.total, items };
    }
    case "get_product_details": {
      const { slug } = z.object({ slug: z.string().max(120) }).parse(rawArgs);
      const p = await getPublicProduct(slug);
      if (!p) return { error: "Product not found or not available" };
      const prices = p.variants.map((v) => effectivePrice(v));
      const rating = p.reviews.length ? p.reviews.reduce((s, r) => s + r.rating, 0) / p.reviews.length : null;
      const fromPrice = formatMoney(Math.min(...prices), ctx.currency);
      const ref: ProductRef = {
        id: p.id,
        slug: p.slug,
        title: p.title,
        vendorName: p.vendor.name,
        priceCents: Math.min(...prices),
        inStock: p.variants.some((v) => v.stock > 0),
        imageUrl: p.images[0]?.url ?? null,
        url: `/products/${p.slug}`,
        rating,
        onSale: p.variants.some((v) => v.salePriceCents !== null),
        fromPrice,
      };
      ctx.seen.set(p.slug, ref);
      return {
        slug: p.slug,
        title: p.title,
        vendor: p.vendor.name,
        category: p.category.name,
        description: p.description.slice(0, 1200),
        shipping_info: p.shippingInfo,
        return_info: p.returnInfo,
        variants: p.variants.map((v) => ({ name: v.name, options: v.options, price: formatMoney(effectivePrice(v), ctx.currency), regular_price: formatMoney(v.priceCents, ctx.currency), on_sale: v.salePriceCents !== null, in_stock: v.stock > 0, stock_note: v.stock === 0 ? "out of stock" : v.stock <= 5 ? `only ${v.stock} left` : "in stock" })),
        rating,
        review_count: p.reviews.length,
        url: ref.url,
      };
    }
    case "list_categories": {
      const cats = await db.category.findMany({ where: { isActive: true }, select: { slug: true, name: true, parent: { select: { slug: true } } }, orderBy: { sortOrder: "asc" } });
      return cats.map((c) => ({ slug: c.slug, name: c.name, parent: c.parent?.slug ?? null }));
    }
    case "get_my_orders": {
      if (!ctx.actor) return { error: "The customer is not signed in. Ask them to sign in to see order status." };
      const { order_number } = z.object({ order_number: z.string().max(20).optional() }).parse(rawArgs ?? {});
      const orders = await db.order.findMany({
        where: { customerId: ctx.actor.userId, ...(order_number ? { number: order_number.toUpperCase() } : {}) },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { vendorOrders: { include: { vendor: { select: { name: true } }, shipments: { orderBy: { createdAt: "desc" }, take: 1 } } } },
      });
      if (orders.length === 0) return { orders: [], note: order_number ? "No order with that number on this account" : "No orders yet" };
      return {
        orders: orders.map((o) => ({
          number: o.number,
          placed: o.createdAt.toISOString().slice(0, 10),
          status: ORDER_STATUS_LABEL[o.status],
          total: formatMoney(o.totalCents, o.currency),
          shipments: o.vendorOrders.map((vo) => ({ shop: vo.vendor.name, status: VENDOR_ORDER_STATUS_LABEL[vo.status], carrier: vo.shipments[0]?.carrier ?? null, tracking: vo.shipments[0]?.trackingNumber ?? null })),
          url: `/account/orders/${o.number}`,
        })),
      };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}
