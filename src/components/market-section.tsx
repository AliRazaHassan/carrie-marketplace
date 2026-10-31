import Link from "next/link";
import clsx from "clsx";

/** Retail shelf section — one job, clear shop CTA. */
export function MarketSection({
  title,
  description,
  href,
  linkLabel = "Shop all",
  tone,
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  tone?: "band" | "ink" | "plain";
  children: React.ReactNode;
}) {
  return (
    <section
      className={clsx(
        tone === "band" && "border-y border-line bg-white",
        tone === "ink" && "bg-brand-900 text-white",
        !tone || tone === "plain" ? "bg-transparent" : undefined,
      )}
    >
      <div className="container-page py-11 sm:py-14">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h2
              className={clsx(
                "font-display text-2xl font-semibold tracking-tight sm:text-[1.85rem]",
                tone === "ink" ? "text-white" : "text-ink",
              )}
            >
              {title}
            </h2>
            {description && (
              <p className={clsx("mt-1.5 max-w-2xl text-sm", tone === "ink" ? "text-white/65" : "text-muted")}>{description}</p>
            )}
          </div>
          {href && (
            <Link
              href={href}
              className={clsx(
                "shrink-0 text-sm font-bold underline-offset-4 hover:underline",
                tone === "ink" ? "text-sky-300" : "text-brand-700",
              )}
            >
              {linkLabel} →
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Factual storefront trust strip — no invented ratings. */
export function MarketTrustBar({ freeShippingLabel }: { freeShippingLabel?: string }) {
  const items = [
    { title: "Multi-vendor marketplace", body: "Independent fitness & wellness shops in one cart" },
    { title: freeShippingLabel || "Free shipping threshold", body: "Shown at checkout when the order qualifies" },
    { title: "Secure checkout", body: "Card details never touch this site" },
    { title: "Shop by focus", body: "Fitness · recovery · nutrition · wellness" },
  ];
  return (
    <div className="border-b border-line bg-white">
      <div className="container-page grid grid-cols-2 gap-px bg-line py-0 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.title} className="bg-white px-4 py-4 sm:px-5 sm:py-5">
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">{item.title}</div>
            <p className="mt-1 text-sm text-muted">{item.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
