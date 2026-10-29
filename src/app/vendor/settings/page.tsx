import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Notice, PageHeader } from "@/components/ui";
import { StoreSettingsForm } from "@/components/client/store-settings-form";

export const metadata: Metadata = { title: "Store settings" };

export default async function VendorSettings() {
  const actor = await requirePageActor("/vendor/settings", "VENDOR");
  const v = await db.vendor.findUniqueOrThrow({ where: { id: actor.vendorId! } });
  if (v.status === "SUSPENDED") return <Notice tone="danger">Suspended stores cannot be edited.</Notice>;
  const social = (v.socialLinks ?? {}) as Record<string, string>;
  return (
    <div>
      <PageHeader title="Store settings" description={`Your store address is /vendors/${v.slug} — it stays the same if you rename the store.`} />
      <StoreSettingsForm initial={{ name: v.name, tagline: v.tagline ?? "", description: v.description ?? "", supportEmail: v.supportEmail ?? "", websiteUrl: v.websiteUrl ?? "", logoUrl: v.logoUrl ?? "", bannerUrl: v.bannerUrl ?? "", instagram: social.instagram ?? "", facebook: social.facebook ?? "", tiktok: social.tiktok ?? "", x: social.x ?? "" }} />
    </div>
  );
}
