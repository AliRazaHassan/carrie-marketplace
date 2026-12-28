import Link from "next/link";
import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { Card, Notice, PageHeader } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Settings" };

const cents = (n: number | null) => (n == null ? "" : (n / 100).toFixed(2));
const pct = (bps: number) => String(bps / 100);

export default async function AdminSettings() {
  const s = await getPageSettings();
  const url = "/api/admin/settings";
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Values marked as placeholders are development defaults awaiting the client's confirmed business configuration." />
      <Notice tone="warn" title="Pending client confirmation">Marketplace name, shipping fees, tax rate and policy texts are placeholders. Have them reviewed (including legally) before launch.</Notice>

      <Notice tone="neutral" title="Vendor-managed shipping">Each vendor arranges shipping with their carrier and updates processing, shipped and delivered status in their order dashboard. Shipped orders require tracking. Customers see updates in their orders.</Notice>
      <p className="text-sm"><Link href="/admin/integrations" className="underline">Manage Stripe payments, automatic vendor payouts, SMTP email and OpenAI settings →</Link> · <Link href="/admin/seo" className="underline">Manage product SEO →</Link></p>
      <Card title="Marketplace">
        <JsonForm method="PATCH" url={url} columns={2} fields={[
          { name: "marketplaceName", label: "Marketplace name", required: true },
          { name: "supportEmail", label: "Support email", kind: "email", required: true },
          { name: "tagline", label: "Tagline", wide: true },
          { name: "shippingFlatPerVendorCents", label: `Flat shipping per vendor (${s.currency})`, kind: "money", required: true },
          { name: "freeShippingThresholdCents", label: "Free shipping from (per vendor subtotal)", kind: "money", nullable: true, hint: "Leave blank to disable free shipping" },
          { name: "taxRateBps", label: "Tax rate (%)", kind: "percent", required: true, hint: "Single flat rate — confirm tax rules for your jurisdiction" },
          { name: "returnWindowDays", label: "Return window (days)", kind: "int", required: true },
          { name: "payoutHoldDays", label: "Payout hold after payment (days)", kind: "int", required: true },
          { name: "minimumPayoutCents", label: "Minimum payout", kind: "money", required: true },
          { name: "lowStockThreshold", label: "Low-stock alert threshold", kind: "int", required: true },
          { name: "reservationMinutes", label: "Checkout stock reservation (minutes)", kind: "int", required: true },
          { name: "requireProductModeration", label: "New and edited products need admin approval", kind: "checkbox", wide: true },
        ]} initial={{
          marketplaceName: s.marketplaceName, supportEmail: s.supportEmail, tagline: s.tagline,
          shippingFlatPerVendorCents: cents(s.shippingFlatPerVendorCents), freeShippingThresholdCents: cents(s.freeShippingThresholdCents), taxRateBps: pct(s.taxRateBps),
          returnWindowDays: String(s.returnWindowDays), payoutHoldDays: String(s.payoutHoldDays), minimumPayoutCents: cents(s.minimumPayoutCents),
          lowStockThreshold: String(s.lowStockThreshold), reservationMinutes: String(s.reservationMinutes), requireProductModeration: s.requireProductModeration,
        }} submitLabel="Save marketplace settings" success="Settings saved" testId="settings-marketplace" />
      </Card>

      <Card title="Homepage & policies">
        <JsonForm method="PATCH" url={url} fields={[
          { name: "heroHeadline", label: "Hero headline", required: true },
          { name: "heroSubheadline", label: "Hero subheadline", kind: "textarea" },
          { name: "shippingPolicy", label: "Shipping policy", kind: "textarea", required: true },
          { name: "returnPolicy", label: "Return policy", kind: "textarea", required: true },
        ]} initial={{ heroHeadline: s.heroHeadline, heroSubheadline: s.heroSubheadline, shippingPolicy: s.shippingPolicy, returnPolicy: s.returnPolicy }} submitLabel="Save content" success="Content saved" />
      </Card>

      <Card title="AI shopping assistant">
        <JsonForm method="PATCH" url={url} columns={2} fields={[
          { name: "aiAssistantEnabled", label: "Assistant enabled on the storefront", kind: "checkbox", wide: true },
          { name: "aiDailyMessageLimit", label: "Daily message budget (all visitors)", kind: "int", required: true },
          { name: "aiPerClientHourlyLimit", label: "Messages per visitor per hour", kind: "int", required: true },
          { name: "aiSystemNote", label: "Extra guidance for the assistant", kind: "textarea", nullable: true, wide: true, hint: "Tone or focus only. The assistant can never change prices, policies or orders." },
        ]} initial={{ aiAssistantEnabled: s.aiAssistantEnabled, aiDailyMessageLimit: String(s.aiDailyMessageLimit), aiPerClientHourlyLimit: String(s.aiPerClientHourlyLimit), aiSystemNote: s.aiSystemNote ?? "" }} submitLabel="Save assistant settings" success="Assistant settings saved" />
      </Card>
    </div>
  );
}

