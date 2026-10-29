"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
import type { PolicySection } from "@/lib/policies";

/** Adapted from 21st.dev Privacy Policy Collapsible Card pattern. */
export function PolicyAccordion({ sections, defaultOpen }: { sections: PolicySection[]; defaultOpen?: string }) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? sections[0]?.id ?? null);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white/80 shadow-[0_10px_40px_rgba(15,23,42,0.05)] backdrop-blur">
      <div className="divide-y divide-line">
        {sections.map((s) => {
          const isOpen = open === s.id;
          return (
            <div key={s.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : s.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-sand/60 sm:px-6"
              >
                <span className="font-medium text-ink">{s.title}</span>
                <ChevronDown className={clsx("h-4 w-4 shrink-0 text-muted transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
              </button>
              <div className={clsx("grid transition-[grid-template-rows] duration-200", isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                <div className="overflow-hidden">
                  <p className="whitespace-pre-line px-5 pb-5 text-sm leading-relaxed text-ink-soft sm:px-6">{s.body}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
