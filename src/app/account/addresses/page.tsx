import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { AddressEditor } from "@/components/client/account-forms";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "Addresses" };

export default async function AddressesPage() {
  const actor = await requirePageActor("/account/addresses");
  const addresses = await db.address.findMany({ where: { userId: actor.userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return (
    <div className="space-y-6">
      <PageHeader title="Addresses" description="Saved addresses are offered at checkout." />
      {addresses.length === 0 ? (
        <EmptyState title="No saved addresses" description="Add one below, or save it during checkout." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <div key={a.id} className="card p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{a.fullName}</div>
                  <div className="text-muted">{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}, {a.region} {a.postalCode}<br />{a.country}{a.phone ? ` · ${a.phone}` : ""}</div>
                </div>
                {a.isDefault && <Badge tone="brand">Default</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {!a.isDefault && <ActionButton method="PATCH" url={`/api/account/addresses/${a.id}`} body={{ fullName: a.fullName, line1: a.line1, line2: a.line2, city: a.city, region: a.region, postalCode: a.postalCode, country: a.country, phone: a.phone, isDefault: true }} success="Default address updated">Make default</ActionButton>}
                <ActionButton method="DELETE" url={`/api/account/addresses/${a.id}`} variant="ghost" success="Address removed" confirm={{ title: "Remove this address?", message: "Past orders keep their own copy of the address.", confirmLabel: "Remove" }}>Remove</ActionButton>
              </div>
            </div>
          ))}
        </div>
      )}
      <Card title="Add an address"><AddressEditor /></Card>
    </div>
  );
}
