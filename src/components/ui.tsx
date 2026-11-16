import Link from "next/link";
import clsx from "clsx";
import type { ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap",
    {
      primary: "bg-brand-700 text-white shadow-sm hover:bg-brand-600",
      secondary: "border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 hover:border-slate-300",
      ghost: "text-ink-soft hover:bg-sand",
      danger: "bg-danger-600 text-white shadow-sm hover:brightness-95",
      accent: "bg-accent-500 text-ink shadow-sm hover:bg-accent-600 hover:text-white",
    }[variant],
    { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" }[size],
    extra,
  );
}

export function ButtonLink({ href, children, variant, size, className }: { href: string; children: ReactNode; variant?: Variant; size?: Size; className?: string }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

const TONES = {
  neutral: "bg-sand text-ink-soft",
  brand: "bg-brand-50 text-brand-700",
  ok: "bg-ok-50 text-ok-700",
  warn: "bg-warn-50 text-warn-700",
  danger: "bg-danger-50 text-danger-600",
  accent: "bg-accent-100 text-accent-600",
} as const;

export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

const STATUS_TONES: Record<string, Tone> = {
  ACTIVE: "ok", APPROVED: "ok", PUBLISHED: "ok", PAID: "ok", DELIVERED: "ok", SHIPPED: "brand", SUCCEEDED: "ok", PROCESSED: "ok", SENT: "ok", RESOLVED: "ok", CONVERTED: "ok", FULFILLED: "ok",
  APPLIED: "warn", UNDER_REVIEW: "warn", PENDING_REVIEW: "warn", PENDING: "warn", PENDING_PAYMENT: "warn", REQUESTED: "warn", AWAITING_FULFILLMENT: "warn", OPEN: "warn", NEW: "warn", DRAFT: "neutral",
  PROCESSING: "brand", IN_PROGRESS: "brand", PARTIALLY_FULFILLED: "brand", QUALIFIED: "brand", CONTACTED: "brand", REPLIED: "brand", ONBOARDING: "brand",
  REJECTED: "danger", SUSPENDED: "danger", CANCELLED: "danger", FAILED: "danger", REFUNDED: "neutral", PARTIALLY_REFUNDED: "accent", ARCHIVED: "neutral", HIDDEN: "neutral", EXPIRED: "neutral",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={STATUS_TONES[status] ?? "neutral"}>{label ?? status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</Badge>;
}

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={clsx("card min-w-0 p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand-600">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <h3 className="text-base font-semibold" style={{ fontFamily: "var(--font-sans)" }}>{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: Tone }) {
  const inner = (
    <div className={clsx("card h-full p-4 transition", href && "hover:border-brand-200 hover:shadow-sm")}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={clsx("mt-1 text-2xl font-semibold tabular-nums", tone === "danger" && "text-danger-600", tone === "warn" && "text-warn-700")}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function Notice({ tone = "warn", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div role="note" className={clsx("rounded-xl border px-4 py-3 text-sm", { warn: "border-accent-100 bg-warn-50 text-warn-700", danger: "border-danger-50 bg-danger-50 text-danger-600", ok: "border-ok-50 bg-ok-50 text-ok-700", brand: "border-brand-100 bg-brand-50 text-brand-800", neutral: "border-line bg-sand text-ink-soft", accent: "border-accent-100 bg-accent-100 text-accent-600" }[tone])}>
      {title && <div className="font-semibold">{title}</div>}
      <div className={clsx(title && "mt-0.5")}>{children}</div>
    </div>
  );
}

export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (p: number) => string }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={hrefFor(page - 1)} rel="prev">Previous</Link> : <span className={buttonClass("secondary", "sm", "pointer-events-none opacity-40")} aria-disabled>Previous</span>}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && nums[i - 1] !== n - 1 && <span className="px-1 text-muted">…</span>}
          <Link href={hrefFor(n)} aria-current={n === page ? "page" : undefined} className={buttonClass(n === page ? "primary" : "ghost", "sm", "min-w-8")}>
            {n}
          </Link>
        </span>
      ))}
      {page < pages ? <Link className={buttonClass("secondary", "sm")} href={hrefFor(page + 1)} rel="next">Next</Link> : <span className={buttonClass("secondary", "sm", "pointer-events-none opacity-40")} aria-disabled>Next</span>}
    </nav>
  );
}

export function SideNav({ items, current }: { items: { href: string; label: string; badge?: number }[]; current?: string }) {
  return (
    <nav aria-label="Section" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {items.map((it) => (
        <Link key={it.href} href={it.href} aria-current={current === it.href ? "page" : undefined} className={clsx("flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition", current === it.href ? "bg-brand-50 font-semibold text-brand-800" : "text-ink-soft hover:bg-sand")}>
          <span>{it.label}</span>
          {!!it.badge && <span className="rounded-full bg-accent-500 px-1.5 text-xs font-semibold text-ink">{it.badge}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Field({ label, htmlFor, error, hint, children, required }: { label: string; htmlFor: string; error?: string | null; hint?: ReactNode; children: ReactNode; required?: boolean }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
        {required && <span className="text-danger-600"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger-600" role="alert">{error}</p>}
    </div>
  );
}

export function DevAssetNote() {
  return <span className="sr-only">Development placeholder imagery — replace with client brand assets.</span>;
}
