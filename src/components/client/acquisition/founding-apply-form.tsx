"use client";

import { useState } from "react";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";
import { buttonClass } from "@/components/ui";

export function FoundingApplyForm({ referralCode, campaignLive }: { referralCode?: string; campaignLive: boolean }) {
  const { call, pending } = useApi();
  const { push } = useToast();
  const [done, setDone] = useState(false);

  if (!campaignLive) {
    return (
      <div className="rounded-2xl border border-line bg-sand/60 p-6 text-sm text-ink-soft" data-testid="founding-closed">
        Applications are not open yet. An admin must open the Founding Seller campaign (Campaigns → Open applications)
        before this form accepts submissions. Check back soon, or contact the marketplace support email on the site footer.
      </div>
    );
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-ok-700/20 bg-ok-50 p-6">
        <h3 className="text-lg font-semibold text-ok-700">Application received</h3>
        <p className="mt-2 text-sm text-ink-soft">We will follow up using the email you provided. No spam — opt out anytime.</p>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      businessName: String(fd.get("businessName") || ""),
      contactName: String(fd.get("contactName") || ""),
      contactEmail: String(fd.get("contactEmail") || ""),
      contactPhone: String(fd.get("contactPhone") || "") || undefined,
      websiteUrl: String(fd.get("websiteUrl") || "") || undefined,
      category: String(fd.get("category") || "") || undefined,
      country: String(fd.get("country") || "") || undefined,
      city: String(fd.get("city") || "") || undefined,
      productSummary: String(fd.get("productSummary") || ""),
      fulfillmentModel: String(fd.get("fulfillmentModel") || "undecided"),
      partnershipInterest: String(fd.get("partnershipInterest") || "UNDECIDED"),
      marketingConsent: fd.get("marketingConsent") === "on",
      privacyAccepted: fd.get("privacyAccepted") === "on",
      referralCode: referralCode || undefined,
      campaignSlug: "founding-50-vendors",
    };
    const res = await call("POST", "/api/public/founding-sellers", payload);
    if (!res.ok) {
      if (res.error.code !== "IN_FLIGHT") push("error", res.error.message);
      return;
    }
    setDone(true);
    push("success", "Application submitted");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Business name
          <input name="businessName" required className="input mt-1" />
        </label>
        <label className="block text-sm">
          Your name
          <input name="contactName" required className="input mt-1" />
        </label>
        <label className="block text-sm">
          Email
          <input name="contactEmail" type="email" required className="input mt-1" />
        </label>
        <label className="block text-sm">
          Phone (optional)
          <input name="contactPhone" className="input mt-1" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Website
          <input name="websiteUrl" type="url" placeholder="https://" className="input mt-1" />
        </label>
        <label className="block text-sm">
          Category
          <input name="category" className="input mt-1" placeholder="e.g. Wellness" />
        </label>
        <label className="block text-sm">
          Country (ISO)
          <input name="country" maxLength={2} className="input mt-1" placeholder="US" />
        </label>
        <label className="block text-sm">
          City
          <input name="city" className="input mt-1" />
        </label>
        <label className="block text-sm">
          Fulfillment
          <select name="fulfillmentModel" className="input mt-1">
            <option value="undecided">Not sure yet</option>
            <option value="self_ship">I ship orders myself</option>
            <option value="supplier_fulfilled">You list; I fulfill as supplier</option>
            <option value="mixed">Mixed</option>
          </select>
        </label>
        <label className="block text-sm sm:col-span-2">
          Partnership interest
          <select name="partnershipInterest" className="input mt-1">
            <option value="UNDECIDED">Not sure</option>
            <option value="MARKETPLACE_SELLER">Conventional marketplace seller</option>
            <option value="SUPPLIER_FULFILLED">Managed catalog / supplier-fulfilled</option>
          </select>
        </label>
        <label className="block text-sm sm:col-span-2">
          What do you sell?
          <textarea name="productSummary" required minLength={30} rows={4} className="input mt-1" />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="privacyAccepted" required className="mt-1" />
        <span>I acknowledge the <a href="#privacy" className="underline">privacy notice</a> and that my application will be reviewed by the marketplace team.</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="marketingConsent" className="mt-1" />
        <span>Optional: contact me by email about Founding Seller onboarding. I can opt out anytime.</span>
      </label>
      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending ? "Submitting…" : "Apply as Founding Seller"}
      </button>
    </form>
  );
}
