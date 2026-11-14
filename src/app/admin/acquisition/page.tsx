import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { ensureFoundingCampaign } from "@/features/vendor-acquisition/campaigns";
import { AcquisitionConcierge } from "@/components/client/acquisition/concierge-panel";
import { Search, UsersRound, Send, UserRoundCheck, ArrowRight, ArrowUpRight, ShieldCheck, PlugZap, AlertCircle, Sparkles, CheckCircle2, MapPin } from "lucide-react";

export const metadata: Metadata = { title: "Overview | Carrie Vendor Growth" };

export default async function AcquisitionCommandCenter() {
  const actor = await requirePageActor("/admin/acquisition", "ADMIN");
  await ensureFoundingCampaign(actor);
  const metrics = await commandCenterMetrics(actor);
  const sources = discoverySourceStatuses();
  const o = metrics.overview;
  const placesReady = !!sources.find((s) => s.id === "GOOGLE_PLACES")?.available;
  const aiReady = (process.env.AI_PROVIDER === "gemini" && !!process.env.GEMINI_API_KEY) ||
    (process.env.AI_PROVIDER === "openai" && !!process.env.OPENAI_API_KEY);
  const emailReady = process.env.EMAIL_PROVIDER === "resend" && !!process.env.RESEND_API_KEY;

  const stats = [
    { label: "Vendors found", value: o.totalDiscovered, note: "Total business prospects", icon: Search, href: "/admin/acquisition/pipeline" },
    { label: "Ready to contact", value: o.contactableLeads, note: "Contact permission recorded", icon: UsersRound, href: "/admin/acquisition/pipeline" },
    { label: "Conversations", value: o.contactedLeads, note: "Contacted or replied", icon: Send, href: "/admin/acquisition/outreach" },
    { label: "Active sellers", value: o.activatedVendors, note: "Completed onboarding", icon: UserRoundCheck, href: "/admin/acquisition/onboarding" },
  ];
  const steps = [
    { number: "01", title: "Find vendors", description: "Discover businesses in California or research a website.", icon: Search, href: "/admin/acquisition/discover", action: "Search businesses", count: o.totalDiscovered, countLabel: "found" },
    { number: "02", title: "Review leads", description: "Check business details, qualify prospects and manage your list.", icon: ShieldCheck, href: "/admin/acquisition/pipeline", action: "Open pipeline", count: o.qualifiedLeads, countLabel: "qualified" },
    { number: "03", title: "Contact sellers", description: "Generate a draft, approve it and track replies in one place.", icon: Send, href: "/admin/acquisition/outreach", action: "View messages", count: o.outreachPending, countLabel: "awaiting outreach" },
    { number: "04", title: "Get them selling", description: "Invite interested vendors and track their setup progress.", icon: UserRoundCheck, href: "/admin/acquisition/onboarding", action: "View onboarding", count: o.vendorsInOnboarding, countLabel: "in progress" },
  ];
  const configItems = [
    { name: "Business discovery", ready: placesReady, details: placesReady ? "API key detected — test connection" : "Google Places key needed" },
    { name: "AI assistance", ready: aiReady, details: aiReady ? "Key detected — test connection" : "Gemini or OpenAI key needed" },
    { name: "Email delivery", ready: emailReady, details: emailReady ? "Sender configured — verify delivery" : "Email provider not configured" },
  ];
  const readyCount = configItems.filter((s) => s.ready).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Vendor growth dashboard
          </div>
          <h1 className="text-[30px] font-bold tracking-tight text-slate-950 sm:text-[38px]">Good to see you.</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-6 text-slate-500">
            Your California seller recruitment, all in one place. Start by finding businesses, then guide them through to onboarding.
          </p>
        </div>
        <Link href="/admin/acquisition/discover" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700">
          <Search size={17}/> Find vendors <ArrowRight size={16}/>
        </Link>
      </div>

      <section aria-label="Recruitment statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, note, icon: Icon, href }) => (
          <Link key={label} href={href} className="group rounded-[18px] border border-slate-200 bg-white p-5 shadow-[0_5px_20px_rgba(15,23,42,0.025)] transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-slate-500">{label}</span>
              <span className="rounded-xl bg-slate-100 p-2.5 text-slate-600"><Icon size={18}/></span>
            </div>
            <div className="mt-2 text-4xl font-bold tabular-nums tracking-tight text-slate-900">{value}</div>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
              {note}<ArrowUpRight size={15} className="text-slate-400 transition group-hover:text-slate-900" />
            </div>
          </Link>
        ))}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-950">Your recruitment workflow</h2>
            <p className="mt-1 text-sm text-slate-500">Four steps. Work through them from left to right.</p>
          </div>
          <Link href="/admin/acquisition/pipeline" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900">View all leads <ArrowRight size={15}/></Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {steps.map(({ number, title, description, icon: Icon, href, action, count, countLabel }) => (
            <Link key={number} href={href} className="group flex flex-col rounded-[18px] border border-slate-200 bg-white p-5 transition hover:border-slate-400 hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider text-slate-400">STEP {number}</span>
                <span className="rounded-xl bg-[#eef3fb] p-3 text-[#27456b]"><Icon size={21} strokeWidth={1.8}/></span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-2 min-h-14 text-[13px] leading-5 text-slate-500">{description}</p>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <span className="text-sm font-bold tabular-nums text-slate-900">{count}</span>
                <span className="ml-1 text-xs text-slate-500">{countLabel}</span>
              </div>
              <div className="mt-4 flex items-center gap-2 text-[13px] font-semibold text-[#27456b]">{action} <ArrowRight size={15} className="transition group-hover:translate-x-1"/></div>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.9fr)]">
        <section className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start gap-3">
            <span className="rounded-xl bg-[#eef3fb] p-2.5 text-[#27456b]"><Sparkles size={20}/></span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Ask your growth assistant</h2>
              <p className="mt-1 text-[13px] text-slate-500">Find answers from your vendor data or start a guided search.</p>
            </div>
          </div>
          <AcquisitionConcierge />
        </section>
        <section className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Connection readiness</h2>
              <p className="mt-1 text-xs text-slate-500">{readyCount} of 3 integrations have credentials</p>
            </div>
            <PlugZap className="text-slate-400" size={21}/>
          </div>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-[#27456b]" style={{ width: `${readyCount / 3 * 100}%` }} />
          </div>
          <div className="space-y-4">
            {configItems.map((item) => (
              <div key={item.name} className="flex items-start gap-3">
                {item.ready ? <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-emerald-600" /> : <AlertCircle size={19} className="mt-0.5 shrink-0 text-amber-600"/>}
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-slate-800">{item.name}</div>
                  <p className="mt-0.5 text-xs text-slate-500">{item.details}</p>
                </div>
              </div>
            ))}
          </div>
          <Link href="/admin/acquisition/settings" className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50">Manage connections <ArrowRight size={15}/></Link>
        </section>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-[13px] text-slate-600">
        <MapPin size={17} className="text-[#27456b]"/>
        <span className="font-semibold text-slate-800">Target market:</span> California, United States
        <span className="mx-2 text-slate-300">•</span>
        <Link href="/founding-sellers" className="inline-flex items-center gap-1 font-semibold text-[#27456b] hover:underline">View seller application page <ArrowUpRight size={15}/></Link>
      </div>
    </div>
  );
}
