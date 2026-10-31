"use client";

import { usePathname } from "next/navigation";

/** Storefront footer only — hidden on admin/vendor dashboards (those use GlassShell footer). */
export function FooterShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || pathname === "/vendor" || pathname.startsWith("/vendor/")) return null;
  return <footer className="mt-16 border-t border-line bg-sand/50">{children}</footer>;
}
