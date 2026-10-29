/**
 * HTTP smoke sweep: requests every page as guest, customer, vendor and admin and
 * reports any non-2xx/3xx response or server error page. Usage: tsx scripts/smoke.ts [baseUrl]
 */
import "dotenv/config";
import { db } from "@/lib/db";

const base = process.argv[2] ?? "http://localhost:3000";

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email, password }) });
  if (!res.ok) throw new Error(`login ${email} failed: ${res.status} ${await res.text()}`);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function sweep(label: string, cookie: string, paths: string[]) {
  let bad = 0;
  for (const p of paths) {
    const res = await fetch(`${base}${p}`, { headers: { cookie }, redirect: "manual" });
    const body = res.status < 300 ? await res.text() : "";
    const expected404 = p.startsWith("/nope-");
    const broken = expected404 ? res.status !== 404 : res.status >= 400 || /Something went wrong|Application error/i.test(body);
    if (broken) bad++;
    console.log(`${broken ? "FAIL" : "ok  "} ${label.padEnd(8)} ${res.status} ${p}${res.status >= 300 && res.status < 400 ? ` -> ${res.headers.get("location")}` : ""}`);
  }
  return bad;
}

async function main() {
  const product = await db.product.findFirstOrThrow({ where: { status: "PUBLISHED" } });
  const vendor = await db.vendor.findFirstOrThrow({ where: { status: "ACTIVE" }, include: { owner: true } });
  const vProduct = await db.product.findFirstOrThrow({ where: { vendorId: vendor.id } });
  const vOrder = await db.vendorOrder.findFirst({ where: { vendorId: vendor.id } });
  const order = await db.order.findFirstOrThrow({ where: { customer: { email: "ava@example.com" } }, orderBy: { createdAt: "asc" } });
  const ticket = await db.supportTicket.findFirstOrThrow();
  const lead = await db.vendorLead.findFirstOrThrow();
  const pending = await db.vendor.findFirstOrThrow({ where: { status: "APPLIED" } });
  const custTicket = await db.supportTicket.findFirst({ where: { user: { email: "ben@example.com" } } });

  const publicPaths = ["/", "/products", "/products?q=mug&sort=price_asc", `/products/${product.slug}`, "/vendors", `/vendors/${vendor.slug}`, "/cart", "/login", "/register", "/sell", "/support", "/policies/privacy", "/policies/terms", "/policies/shipping", "/policies/returns", "/policies/cookies", "/policies/vendor-terms", "/policies/vendor-returns", "/nope-404", "/api/health"];
  let bad = await sweep("guest", "", [...publicPaths, "/checkout", "/account", "/vendor", "/admin"]);

  const cust = await login("ava@example.com", "DemoPass-2026!");
  bad += await sweep("customer", cust, ["/", "/cart", "/checkout", "/account", "/account/addresses", "/account/orders", `/account/orders/${order.number}`, "/account/support", "/vendor", "/admin"]);
  const ben = await login("ben@example.com", "DemoPass-2026!");
  if (custTicket) bad += await sweep("customer", ben, [`/account/support/${custTicket.id}`]);

  const ven = await login(vendor.owner.email, "DemoPass-2026!");
  bad += await sweep("vendor", ven, ["/vendor", "/vendor/products", "/vendor/products/new", `/vendor/products/${vProduct.id}`, "/vendor/orders", ...(vOrder ? [`/vendor/orders/${vOrder.id}`] : []), "/vendor/earnings", "/vendor/settings", "/vendor/inquiries", "/admin"]);

  const adm = await login("admin@example.com", process.env.SEED_ADMIN_PASSWORD || "AdminPass-2026!");
  bad += await sweep("admin", adm, ["/admin", "/admin?range=7d", "/admin/vendors", `/admin/vendors/${pending.id}`, `/admin/vendors/${vendor.id}`, "/admin/products", "/admin/categories", "/admin/orders", `/admin/orders/${order.number}`, "/admin/refunds", "/admin/payouts", "/admin/commissions", "/admin/reviews", "/admin/support", `/admin/support/${ticket.id}`, "/admin/recruitment", "/admin/recruitment?due=1", `/admin/recruitment/${lead.id}`, "/admin/content", "/admin/settings", "/admin/reports", "/admin/system", "/admin/audit", "/api/admin/reports/orders?range=30d"]);

  console.log(bad ? `\n${bad} failing request(s)` : "\nAll requests ok");
  process.exitCode = bad ? 1 : 0;
}

main().finally(() => db.$disconnect());
