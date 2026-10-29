import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { bpsToPercentLabel } from "@/lib/money";
import { dateFmt } from "@/lib/page-data";
import { Card, Notice, PageHeader } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Commissions" };

export default async function AdminCommissions() {
  const [rules, history] = await Promise.all([
    db.commissionRule.findMany({ where: { isActive: true }, include: { vendor: { select: { id: true, name: true } }, category: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
    db.commissionRule.findMany({ where: { isActive: false }, orderBy: { updatedAt: "desc" }, take: 20, include: { vendor: { select: { name: true } }, category: { select: { name: true } } } }),
  ]);
  const def = rules.find((r) => r.scope === "DEFAULT");
  return (
    <div className="space-y-6">
      <PageHeader title="Commissions" description="Precedence: vendor override → category rate → marketplace default. Commission applies to item sales; shipping goes to the vendor. Every order stores the rate used, so changes never alter past orders." />
      {!def && <Notice tone="danger">No default commission is set. Orders will use 0% until you set one.</Notice>}
      <Card title="Marketplace default">
        <p className="mb-3 text-sm text-muted">Current: <strong>{def ? bpsToPercentLabel(def.rateBps) : "not set"}</strong>{def ? ` since ${dateFmt(def.createdAt)}` : ""}. The rate itself is a client business decision.</p>
        <JsonForm method="PUT" url="/api/admin/commissions" fields={[{ name: "rateBps", label: "Default commission (%)", kind: "percent", required: true }]} initial={{ rateBps: def ? String(def.rateBps / 100) : "" }} submitLabel="Save default" success="Default commission updated" />
      </Card>
      <Card title="Overrides">
        <ul className="divide-y divide-line text-sm">
          {rules.filter((r) => r.scope !== "DEFAULT").map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>{r.scope === "VENDOR" ? <>Vendor <Link href={`/admin/vendors/${r.vendor?.id}`} className="font-medium hover:underline">{r.vendor?.name}</Link></> : <>Category <Link href="/admin/categories" className="font-medium hover:underline">{r.category?.name}</Link></>}{r.note ? ` — ${r.note}` : ""}</span>
              <span className="font-semibold">{bpsToPercentLabel(r.rateBps)}</span>
            </li>
          ))}
          {rules.filter((r) => r.scope !== "DEFAULT").length === 0 && <li className="py-2 text-muted">No overrides. Set vendor overrides on a vendor&apos;s page and category rates on the Categories page.</li>}
        </ul>
      </Card>
      <Card title="Recent rate history">
        <ul className="space-y-1 text-sm text-muted">
          {history.map((r) => <li key={r.id}>{dateFmt(r.createdAt)} → {dateFmt(r.updatedAt)} · {r.scope.toLowerCase()} {r.vendor?.name ?? r.category?.name ?? ""} · {bpsToPercentLabel(r.rateBps)}</li>)}
          {history.length === 0 && <li>No previous rates.</li>}
        </ul>
      </Card>
    </div>
  );
}
