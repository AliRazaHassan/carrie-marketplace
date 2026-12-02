/**
 * Template marketplace legal copy. Marked as draft pending counsel review —
 * replace via Admin → Settings where applicable, or edit this module for static pages.
 */

export type PolicyKind =
  | "privacy"
  | "terms"
  | "shipping"
  | "returns"
  | "cookies"
  | "vendor-terms"
  | "vendor-returns";

export type PolicySection = { id: string; title: string; body: string };

export type PolicyDoc = {
  kind: PolicyKind;
  title: string;
  eyebrow: string;
  summary: string;
  updatedLabel: string;
  sections: PolicySection[];
  /** Extra note shown under the accordion (e.g. return window from settings). */
  footerNote?: string;
};

export const POLICY_KINDS: PolicyKind[] = [
  "privacy",
  "terms",
  "shipping",
  "returns",
  "cookies",
  "vendor-terms",
  "vendor-returns",
];

export function isPolicyKind(value: string): value is PolicyKind {
  return (POLICY_KINDS as string[]).includes(value);
}

export function buildPolicyDocs(ctx: {
  marketplaceName: string;
  supportEmail: string;
  returnWindowDays: number;
  shippingPolicy: string;
  returnPolicy: string;
}): Record<PolicyKind, PolicyDoc> {
  const {
    marketplaceName: name,
    supportEmail,
    returnWindowDays,
    shippingPolicy,
    returnPolicy,
  } = ctx;
  const updatedLabel = "Draft template · pending client legal review";

  return {
    privacy: {
      kind: "privacy",
      title: "Privacy Policy",
      eyebrow: "Your data",
      summary: `How ${name} collects, uses, and protects personal information when you shop, sell, or contact us.`,
      updatedLabel,
      sections: [
        {
          id: "who",
          title: "Who we are",
          body: `${name} operates a multivendor marketplace. We process account, order, and support data so buyers can purchase from independent shops and sellers can fulfil those orders. Contact: ${supportEmail}.`,
        },
        {
          id: "collect",
          title: "What we collect",
          body: "Account details (name, email, password hash), shipping addresses, order and payment status metadata, device/session data for security, messages you send to support or the assistant, and seller application / shop profile data. Card numbers are handled by our payment provider and are not stored on this site.",
        },
        {
          id: "use",
          title: "How we use data",
          body: "To create and secure accounts, process and fulfil orders, show tracking and order history, prevent fraud and abuse, improve the catalog experience, notify you about order status, and operate seller tools. We do not sell personal data.",
        },
        {
          id: "share",
          title: "Sharing",
          body: "We share necessary order and shipping details with the shops that must fulfil your purchase, and with payment, hosting, email, and AI assistant providers that process data on our behalf under contractual safeguards. Assistant questions and relevant catalog context may be processed by our AI provider to generate replies. Avoid including payment details or sensitive personal information in chat. We may disclose information when required by law.",
        },
        {
          id: "rights",
          title: "Your choices",
          body: `You can update account details in your profile, request access or deletion by emailing ${supportEmail}, and opt out of non-essential marketing if we send any. Sellers can update shop and product information from the vendor dashboard.`,
        },
        {
          id: "retention",
          title: "Retention & security",
          body: "We keep order and financial records as needed for tax, dispute, and legal obligations. Access is limited to authorized systems and staff. No method of transmission is perfectly secure; report concerns to support promptly.",
        },
      ],
    },
    terms: {
      kind: "terms",
      title: "Terms of Service",
      eyebrow: "Marketplace rules",
      summary: `The agreement between you and ${name} for browsing, buying, and selling on this platform.`,
      updatedLabel,
      sections: [
        {
          id: "acceptance",
          title: "Acceptance",
          body: `By creating an account or placing an order on ${name}, you agree to these Terms, our Privacy Policy, Shipping Policy, and Returns Policy. If you do not agree, do not use the marketplace.`,
        },
        {
          id: "accounts",
          title: "Accounts",
          body: "You must provide accurate information and keep your login secure. You are responsible for activity under your account. We may suspend accounts that violate these Terms, abuse the platform, or pose a risk to buyers or sellers.",
        },
        {
          id: "marketplace",
          title: "Marketplace model",
          body: `${name} hosts independent shops. Product listings, shipping times, and product-specific return rules are set by each seller (within marketplace policies). We facilitate checkout, payments status, and order tools; fulfilment is performed by the selling shop.`,
        },
        {
          id: "orders",
          title: "Orders & pricing",
          body: "Prices are shown in the marketplace currency before you pay. Taxes and shipping are calculated at checkout based on current settings. An order is confirmed only after payment succeeds. Inventory may change; if an item cannot be fulfilled, we coordinate with the seller on cancellation or refund per policy.",
        },
        {
          id: "prohibited",
          title: "Prohibited use",
          body: "Do not list illegal or restricted goods, misrepresent products, scrape the site abusively, interfere with other users, or attempt unauthorized access. Sellers must honour published policies and applicable consumer law.",
        },
        {
          id: "liability",
          title: "Limitation",
          body: `To the fullest extent permitted by law, ${name} is not liable for indirect or consequential losses arising from purchases between buyers and independent sellers. Nothing in these Terms limits rights that cannot be waived under mandatory consumer law.`,
        },
        {
          id: "contact",
          title: "Contact",
          body: `Questions about these Terms: ${supportEmail}.`,
        },
      ],
    },
    shipping: {
      kind: "shipping",
      title: "Shipping Policy",
      eyebrow: "Delivery",
      summary: "How multivendor orders ship, fees, and tracking.",
      updatedLabel,
      sections: [
        {
          id: "overview",
          title: "How shipping works",
          body: shippingPolicy,
        },
        {
          id: "vendors",
          title: "Multiple shops in one cart",
          body: "When your cart includes items from more than one shop, each shop ships its own items. You may receive multiple packages and tracking numbers for a single checkout.",
        },
        {
          id: "times",
          title: "Processing times",
          body: "Sellers should state handling times on their listings. Marketplace estimates are not guarantees; delays from carriers or customs are outside our direct control. Contact support if a shipment is overdue relative to the seller’s stated window.",
        },
        {
          id: "addresses",
          title: "Addresses & duties",
          body: "Provide a complete, deliverable address. International duties, taxes, or brokerage fees (if any) are the buyer’s responsibility unless a listing says otherwise.",
        },
      ],
    },
    returns: {
      kind: "returns",
      title: "Returns & Refunds",
      eyebrow: "Buyers",
      summary: `How to request a return and what the ${returnWindowDays}-day window covers.`,
      updatedLabel,
      footerNote: `Default return window: ${returnWindowDays} days from delivery, unless a listing states a stricter product-specific policy.`,
      sections: [
        {
          id: "overview",
          title: "Marketplace return policy",
          body: returnPolicy,
        },
        {
          id: "window",
          title: "Return window",
          body: `Eligible items may be returned within ${returnWindowDays} days of delivery unless the product page lists a different return rule from the seller. Final-sale or perishable items may be excluded when clearly marked.`,
        },
        {
          id: "process",
          title: "How to request a return",
          body: "Open the order in your account, select the item, and submit a return request with a reason. Marketplace operations reviews the request with the selling shop. Approved returns receive return instructions; marketplace administrators authorize refunds to the original payment method after the required checks.",
        },
        {
          id: "condition",
          title: "Condition",
          body: "Items should be unused and in original packaging where applicable, unless the issue is a defect or shipping damage. Photograph damage before returning when reporting a carrier issue.",
        },
        {
          id: "refunds",
          title: "Refunds",
          body: "Approved refunds are processed to the original payment method. Shipping fees may be non-refundable unless the return is due to seller error or a defective item.",
        },
      ],
    },
    cookies: {
      kind: "cookies",
      title: "Cookie Policy",
      eyebrow: "Site technology",
      summary: `How ${name} uses cookies and similar technologies.`,
      updatedLabel,
      sections: [
        {
          id: "essential",
          title: "Essential cookies",
          body: "We use session cookies to keep you signed in, protect against CSRF, remember cart contents, and operate checkout securely. These are required for the site to function.",
        },
        {
          id: "prefs",
          title: "Preferences",
          body: "We may store light preferences such as display currency so the storefront stays consistent during your visit.",
        },
        {
          id: "analytics",
          title: "Analytics",
          body: "If analytics tools are enabled in a future release, we will update this page and only use them to understand aggregate traffic, not to sell personal profiles.",
        },
        {
          id: "control",
          title: "Your controls",
          body: "You can block cookies in your browser; some features (cart, login) may stop working. Clearing cookies signs you out and empties a locally held cart session.",
        },
      ],
    },
    "vendor-terms": {
      kind: "vendor-terms",
      title: "Vendor Terms",
      eyebrow: "Sellers",
      summary: `Rules for shops that sell on ${name}.`,
      updatedLabel,
      sections: [
        {
          id: "eligibility",
          title: "Eligibility & approval",
          body: "Sellers apply with accurate business details. Listing rights begin only after marketplace approval. We may reject or suspend shops that misrepresent products, violate law, or harm buyers.",
        },
        {
          id: "listings",
          title: "Listings & moderation",
          body: "You must provide truthful titles, descriptions, photos, pricing, and stock. New products may require moderation before publish. You may not list prohibited or infringing goods.",
        },
        {
          id: "fulfilment",
          title: "Fulfilment",
          body: "You are responsible for packing, shipping, tracking updates, and customer communication for your line items. Ship within the handling time stated on your listings.",
        },
        {
          id: "fees",
          title: "Fees & payouts",
          body: "Marketplace commission and payout holds follow Admin settings. Eligible vendors may onboard through Stripe Connect for cleared-earnings transfers and bank payout tracking when enabled. Manual payouts are separately recorded with a transfer reference. A platform-to-Stripe transfer is not confirmation of a bank deposit. Chargebacks or refunds may be deducted from future payouts.",
        },
        {
          id: "returns-duty",
          title: "Returns obligation",
          body: `You must honour the marketplace Returns Policy and your product-level return details. See Vendor Return Policy for seller-specific duties. Default buyer window is ${returnWindowDays} days unless a listing clearly states otherwise and remains lawful.`,
        },
        {
          id: "termination",
          title: "Suspension",
          body: "We may suspend selling privileges for policy breaches, repeated late shipments, or unresolved buyer disputes. Outstanding paid orders must still be fulfilled or refunded.",
        },
      ],
    },
    "vendor-returns": {
      kind: "vendor-returns",
      title: "Vendor Return Policy",
      eyebrow: "Seller duties",
      summary:
        "What every shop must do when a buyer requests a return or refund.",
      updatedLabel,
      footerNote: `Align product “Return details” with this policy. Marketplace default window: ${returnWindowDays} days.`,
      sections: [
        {
          id: "publish",
          title: "Publish clear return rules",
          body: "Set Return details on each product (or rely on the marketplace default). State exclusions (final sale, custom, perishable) before purchase. Unclear rules are interpreted in the buyer’s favour under marketplace policy.",
        },
        {
          id: "respond",
          title: "Respond to requests",
          body: "Review return issues promptly with marketplace operations. Provide a return address and relevant order information. Marketplace administrators authorize refund decisions and payment processing; vendors must provide a clear reason for any disputed request.",
        },
        {
          id: "refunds",
          title: "Refunds & defects",
          body: "Defective, damaged, or materially misdescribed items should be refunded or replaced. Do not require buyers to pay return shipping for seller error. Marketplace admins may intervene on unresolved disputes.",
        },
        {
          id: "costs",
          title: "Who pays return shipping",
          body: "Buyer’s change of mind: return shipping may be deducted unless your listing says otherwise. Seller error or defect: you cover return shipping or issue a prepaid label.",
        },
        {
          id: "records",
          title: "Records",
          body: "Keep photos and notes for damaged returns. Restock or dispose of returned inventory accurately so stock levels stay correct.",
        },
        {
          id: "compliance",
          title: "Legal compliance",
          body: "You remain responsible for consumer-law obligations in jurisdictions where you sell. This template does not replace advice from your own counsel.",
        },
      ],
    },
  };
}
