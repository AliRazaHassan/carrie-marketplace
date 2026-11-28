import { db } from "@/lib/db";
import { configuredConnectEnabled } from "@/lib/payments/connect";
import { money, dateFmt } from "@/lib/page-data";
import { Card, Notice } from "@/components/ui";
import { ConnectButton } from "@/components/client/connect-button";

export async function ConnectPayoutPanel({ vendorId }: { vendorId: string }) {
  if (!(await configuredConnectEnabled())) return null;
  const [vendor, transfers, banks, fmt] = await Promise.all([
    db.vendor.findUniqueOrThrow({ where: { id: vendorId } }),
    db.connectTransfer.findMany({ where: { vendorId }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.connectBankPayout.findMany({ where: { vendorId }, orderBy: { updatedAt: "desc" }, take: 30 }), money(),
  ]);
  return <Card title="Stripe bank payouts">
    <Notice tone="neutral">{vendor.stripeConnectLive ? "Live mode" : "Sandbox — test funds only"}. Connect your bank securely with Stripe. Cleared earnings transfer automatically; bank deposits follow your Stripe payout schedule.</Notice>
    <p className="my-3 text-sm">{vendor.stripeTransfersEnabled ? "Ready to receive automatic transfers" : "Complete Stripe verification to receive automatic transfers"}</p>
    <div className="flex flex-wrap gap-3"><ConnectButton action="onboard">{vendor.stripeAccountId ? "Update bank / verification" : "Connect Stripe"}</ConnectButton>
    {vendor.stripeAccountId && <><ConnectButton action="refresh">Refresh status</ConnectButton><ConnectButton action="dashboard">Open Stripe dashboard</ConnectButton></>}</div>
    <h3 className="mt-5 font-semibold">Transfers to Stripe</h3>
    {transfers.length === 0 ? <p className="text-sm text-muted">No automatic transfers yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>{transfers.map(t => <tr key={t.id}><td>{fmt(t.amountCents)}</td><td>{t.status === "TRANSFERRED" ? "Transferred to Stripe" : t.status}{t.lastError && <p className="text-xs text-muted">{t.lastError}</p>}</td><td>{t.providerRef ?? "—"}</td></tr>)}</tbody></table></div>}
    <h3 className="mt-5 font-semibold">Deposits to your bank</h3>
    {banks.length === 0 ? <p className="text-sm text-muted">No bank deposits reported by Stripe yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Amount</th><th>Status</th><th>Expected arrival</th></tr></thead><tbody>{banks.map(p => <tr key={p.id}><td>{fmt(p.amountCents)}</td><td>{p.status}{p.failureCode && ` · ${p.failureCode}`}</td><td>{p.arrivalAt ? dateFmt(p.arrivalAt) : "—"}</td></tr>)}</tbody></table></div>}
  </Card>;
}
