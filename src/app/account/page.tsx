import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { dateFmt, money } from "@/lib/page-data";
import { ORDER_STATUS_LABEL } from "@/features/orders/states";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { PasswordForm, ProfileForm } from "@/components/client/account-forms";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const actor = await requirePageActor("/account");
  const [user, orders, fmt] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { name: true, email: true, phone: true, role: true, createdAt: true } }),
    db.order.findMany({ where: { customerId: actor.userId }, orderBy: { createdAt: "desc" }, take: 3, select: { number: true, status: true, totalCents: true, createdAt: true } }),
    money(),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title={`Hi, ${user.name.split(" ")[0]}`} description={`${user.email} · member since ${dateFmt(user.createdAt)}`} />
      {orders.length > 0 && (
        <Card title="Recent orders" action={<Link href="/account/orders" className="text-sm font-medium text-brand-700 hover:underline">All orders</Link>}>
          <ul className="divide-y divide-line">
            {orders.map((o) => (
              <li key={o.number} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <Link href={`/account/orders/${o.number}`} className="font-medium hover:underline">{o.number}</Link>
                <span className="text-muted">{dateFmt(o.createdAt)}</span>
                <StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status]} />
                <span className="font-medium tabular-nums">{fmt(o.totalCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Profile"><ProfileForm initial={{ name: user.name, phone: user.phone ?? "" }} /></Card>
        <Card title="Change password"><PasswordForm /></Card>
      </div>
    </div>
  );
}
