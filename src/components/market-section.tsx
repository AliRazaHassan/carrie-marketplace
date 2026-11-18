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
        tone === "band" && "border-y border-line bg-sand/50",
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

export function ShelfFrame({
  children,
  left,
  right,
}: {
  children: React.ReactNode;
  left?: { href: string; image: string; kicker: string; title: string };
  right?: { href: string; image: string; kicker: string; title: string };
}) {
  if (!left && !right) return <>{children}</>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[9.5rem_minmax(0,1fr)_9.5rem] xl:grid-cols-[11rem_minmax(0,1fr)_11rem]">
      {left ? <SideAd {...left} /> : <div className="hidden lg:block" />}
      <div className="min-w-0">{children}</div>
      {right ? <SideAd {...right} /> : <div className="hidden lg:block" />}
    </div>
  );
}

function SideAd({ href, image, kicker, title }: { href: string; image: string; kicker: string; title: string }) {
  return (
    <Link href={href} className="group sticky top-24 hidden overflow-hidden rounded-2xl bg-white ring-1 ring-line lg:block">
      <div className="aspect-[3/4] bg-white">
        <img src={image} alt="" className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="border-t border-line px-3 py-3">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-500">{kicker}</div>
        <div className="mt-1 text-sm font-semibold leading-snug text-ink">{title}</div>
      </div>
    </Link>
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
    <div className="border-b border-line bg-paper">
      <div className="container-page grid grid-cols-2 gap-px bg-line py-0 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.title} className="bg-paper px-3 py-2 sm:px-5 sm:py-4">
            <div className="text-xs font-semibold text-brand-700 sm:uppercase sm:tracking-[0.14em]">{item.title}</div>
            <p className="mt-1 hidden text-sm text-muted sm:block">{item.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
