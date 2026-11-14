import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { LogoutButton } from "@/components/client/logout-button";
import { AcquisitionNavigation } from "@/components/client/acquisition/workspace-navigation";
import { ArrowUpRight, MapPin } from "lucide-react";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageActor("/admin/acquisition", "ADMIN");
  return (
    <div className="acq-shell min-h-screen lg:flex">
      <aside className="hidden w-[260px] shrink-0 border-r border-slate-200/70 bg-white/65 backdrop-blur-2xl lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen">
        <Link href="/admin/acquisition" className="flex h-20 items-center gap-3 border-b border-slate-200/65 px-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-br from-indigo-400 to-sky-600 text-lg font-bold text-white shadow-[0_8px_26px_rgba(91,114,246,.36)]">C</div>
          <div className="leading-tight">
            <div className="text-[16px] font-bold tracking-tight text-slate-900">Carrie</div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-400">Vendor Growth</div>
          </div>
        </Link>
        <div className="flex-1 overflow-y-auto px-3 py-6"><AcquisitionNavigation /></div>
        <div className="border-t border-slate-200/60 p-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/70 p-3 text-xs text-slate-600"><MapPin size={15} className="text-slate-500" /> California, USA</div>
          <div className="mt-3 flex justify-between gap-2 px-2 text-xs">
            <Link className="flex items-center gap-1 font-medium text-slate-500 hover:text-slate-900" href="/founding-sellers">Seller page <ArrowUpRight size={13}/></Link>
            <LogoutButton />
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-5 backdrop-blur sm:px-8 lg:px-10">
          <div className="flex items-center gap-3">
            <Link href="/admin/acquisition" className="text-base font-bold text-slate-900 lg:hidden">Carrie <span className="font-normal text-slate-500">/ Growth</span></Link>
            <span className="hidden text-xs font-medium text-slate-500 lg:inline">Vendor recruitment workspace</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">California, USA</span>
            <Link href="/admin/acquisition/settings" className="text-xs font-semibold text-slate-600 hover:text-slate-900">Settings</Link>
          </div>
        </header>
        <div className="border-b border-slate-200/60 bg-white/75 p-3 backdrop-blur-xl lg:hidden">
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">☰ Browse workspace</summary>
            <div className="mt-3 max-h-80 overflow-y-auto"><AcquisitionNavigation /></div>
          </details>
        </div>
        <main className="mx-auto w-full max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
