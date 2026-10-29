"use client";

import { usePathname } from "next/navigation";
import { SideNav } from "@/components/ui";

export function SectionNav({ items, root }: { items: { href: string; label: string; badge?: number }[]; root: string }) {
  const pathname = usePathname();
  const current = items
    .map((i) => i.href)
    .filter((h) => (h === root ? pathname === root : pathname === h || pathname.startsWith(h + "/")))
    .sort((a, b) => b.length - a.length)[0];
  return <SideNav items={items} current={current} />;
}

export function SectionShell({ title, nav, root, children }: { title: string; nav: { href: string; label: string; badge?: number }[]; root: string; children: React.ReactNode }) {
  return (
    <div className="container-page py-6 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-10">
        <aside className="min-w-0">
          <div className="mb-2 hidden text-xs font-semibold uppercase tracking-wider text-muted lg:block">{title}</div>
          <SectionNav items={nav} root={root} />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
