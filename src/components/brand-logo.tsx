import Link from "next/link";
import clsx from "clsx";

export const BRAND_LOGO_SRC = "/brand/abundance-exchange-logo.jpg";

type Props = {
  /** Visual size preset */
  size?: "nav" | "hero" | "footer";
  href?: string | null;
  className?: string;
  priority?: boolean;
  src?: string;
};

const SIZES = {
  nav: "h-8 w-auto max-w-[7.5rem] xs:max-w-[9rem] sm:h-10 sm:max-w-[13rem]",
  hero: "h-16 w-auto max-w-[min(100%,22rem)] sm:h-20 sm:max-w-[26rem] md:h-24 md:max-w-[30rem]",
  footer: "h-12 w-auto max-w-[14rem]",
} as const;

/** Official Abundance Exchange wordmark + mark. */
export function BrandLogo({
  size = "nav",
  href = "/",
  className,
  priority,
  src = BRAND_LOGO_SRC,
}: Props) {
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="Abundance Exchange — Health, Wellness, Fitness"
      width={640}
      height={240}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      className={clsx("object-contain object-left", SIZES[size], className)}
    />
  );
  if (!href) return img;
  return (
    <Link
      href={href}
      className="inline-flex min-w-0 shrink-0 items-center"
      aria-label="Abundance Exchange home"
    >
      {img}
    </Link>
  );
}
