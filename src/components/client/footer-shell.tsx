"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";

/** Keeps the global footer visible on dashboards with tighter spacing. */
export function FooterShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const onDash = pathname.startsWith("/admin") || pathname.startsWith("/vendor");
  return (
    <footer className={clsx("border-t border-line bg-sand/50", onDash ? "mt-0" : "mt-16")} data-dashboard={onDash ? "true" : undefined}>
      {children}
    </footer>
  );
}
