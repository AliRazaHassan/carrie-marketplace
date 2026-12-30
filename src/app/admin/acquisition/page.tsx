import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { ensureFoundingCampaign } from "@/features/vendor-acquisition/campaigns";
import { AcquisitionConcierge } from "@/components/client/acquisition/concierge-panel";
import { workQueueSnapshot } from "@/features/vendor-acquisition/work-queue";
import { emailOutreachReady } from "@/lib/email";
import { Search, UsersRound, UserRoundCheck, ArrowRight, ArrowUpRight, AlertCircle, CheckCircle2, PlugZap, Sparkles, MapPin } from "lucide-react";

export const metadata: Metadata = { title: "Overview | Carrie Vendor Acquisition" };

export default async function AcquisitionCommandCenter() {
  const actor = await requirePageActor("/admin/acquisition", "ADMIN");
  await ensureFoundingCampaign(actor);
  const [metrics, queue] = await Promise.all([commandCenterMetrics(actor), workQueueSnapshot()]);
  const sources = discoverySourceStatuses();
  const o = metrics.overview;
  const placesReady = !!sources.find((s) => s.id === "GOOGLE_PLACES")?.available;
  const aiReady = (process.env.AI_PROVIDER === "gemini" && !!process.env.GEMINI_API_KEY) ||
    (process.env.AI_PROVIDER === "openai" && !!process.env.OPENAI_API_KEY);
  const emailReady = emailOutreachReady();

  const stats = [
    { label: "Vendors found", value: o.totalDiscovered, note: "business prospects", icon: Search, href: "/admin/acquisition/pipeline" },
    { label: "Qualified leads", value: o.qualifiedLeads, note: "reviewed for fit", icon: UsersRound, href: "/admin/acquisition/pipeline" },
    { label: "Active sellers", value: o.activatedVendors, note: "completed onboarding", icon: UserRoundCheck, href: "/admin/acquisition/onboarding" },
  ];
  const steps = [
    { number: "01", title: "Find vendors", description: "Search nationally or narrow by state and city.", icon: Search, href: "/admin/acquisition/discover", action: "Find vendors" },
    { number: "02", title: "Qualify & contact", description: "Check fit, verified contact details, and channel permission before outreach.", icon: UsersRound, href: "/admin/acquisition/pipeline", action: "Review qualified leads" },
    { number: "03", title: "Invite & onboard", description: "Guide interested vendors to register on Abundance Exchange.", icon: UserRoundCheck, href: "/admin/acquisition/onboarding", action: "Open onboarding" },
  ];
  const configItems = [
    { name: "Business discovery", ready: placesReady, details: placesReady ? "Google Places is connected" : "Places import unavailable; website research remains available" },
    { name: "AI assistance", ready: aiReady, details: aiReady ? "AI is connected" : "OpenAI or Gemini key needed" },
    { name: "Email delivery", ready: emailReady, details: emailReady ? "Sender configured; test delivery before campaigns" : "Email sending is not configured" },
  ];
  const readyCount = configItems.filter((s) => s.ready).length;

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Internal sales & seller recruitment</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Abundance Exchange · Vendor Acquisition</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Carrie finds and qualifies businesses, helps your team reach out, and guides interested sellers to the marketplace registration page.
          </p>
        </div>
        <Link href="/admin/acquisition/discover" className="glass-button min-h-11 gap-2 px-4 text-sm font-semibold">
          <Search size={17} /> Find vendors <ArrowRight size={16} />
        </Link>
      </header>

      <section aria-label="Recruitment statistics" className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ label, value, note, icon: Icon, href }) => (
          <Link key={label} href={href} className="glass-panel group p-4 transition hover:border-slate-300">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-600">{label}</span>
              <Icon size={18} className="text-slate-500" aria-hidden="true" />
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{value}</div>
            <div className="mt-1 text-xs text-slate-500">{note}</div>
          </Link>
        ))}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-950">Today&apos;s work queue</h2>
          <Link href="/admin/acquisition/outreach" className="text-sm font-semibold text-[#27456b] hover:underline">Open outreach <ArrowRight size={15} className="inline"/></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[{label:"New leads to research",count:queue.discoveryReview,href:"/admin/acquisition/pipeline",note:"Verify first-party evidence"},
              {label:"Drafts awaiting review",count:queue.awaitingApproval,href:"/admin/acquisition/outreach?view=review",note:"Review wording and recipient"},
              {label:"Approved messages",count:queue.approved,href:"/admin/acquisition/outreach?view=approved",note:"Check permission before sending"},
              {label:"New replies",count:queue.inbox,href:"/admin/acquisition/outreach?view=inbox",note:"Review vendor intent"},
              {label:"Follow-ups due",count:queue.due,href:"/admin/acquisition/outreach",note:"Prepare eligible drafts"},
              {label:"Delivery issues",count:queue.deliveryIssues,href:"/admin/acquisition/outreach?view=issues",note:"Resolve or suppress"},
              {label:"Sellers onboarding",count:queue.onboarding,href:"/admin/acquisition/onboarding",note:"Verify real account and checks"},
              {label:"Due lead tasks",count:queue.pendingTasks,href:"/admin/leads?tasks=1",note:"Review outstanding work"}].map(item=><Link key={item.label} href={item.href} className="glass-panel group flex flex-col gap-1 p-4 hover:border-slate-300">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">{item.label}<ArrowRight size={15} className="text-slate-400"/></div>
            <span className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{item.count}</span><span className="text-xs text-slate-500">{item.note}</span>
          </Link>)}
        </div>
      </section>
      <section className="grid gap-3 md:grid-cols-3">
        {steps.map(({ title, description, icon: Icon, href, action }) => <Link key={title} href={href} className="glass-panel flex flex-col gap-2 p-4 hover:border-slate-300">
          <Icon size={19} className="text-slate-600" /><h3 className="text-base font-bold text-slate-900">{title}</h3><p className="text-sm text-slate-600">{description}</p><span className="text-sm font-semibold text-[#27456b]">{action} <ArrowRight size={15} className="inline"/></span>
        </Link>)}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(290px,0.8fr)]">
        <section className="glass-panel p-5 sm:p-6">
          <div className="mb-4 flex items-start gap-3">
            <span className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><Sparkles size={19} /></span>
            <div>
              <h2 className="text-base font-bold text-slate-900">AI sales & recruitment assistant</h2>
              <p className="mt-1 text-sm text-slate-600">Get help researching vendors and choosing a next action. Outreach is reviewed by a human before any vendor email is sent.</p>
            </div>
          </div>
          <AcquisitionConcierge />
        </section>

        <section className="glass-panel p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Connections</h2>
              <p className="mt-1 text-xs text-slate-500">{readyCount} of 3 configured</p>
            </div>
            <PlugZap size={19} className="text-slate-500" aria-hidden="true" />
          </div>
          <div className="mt-4 space-y-3">
            {configItems.map((item) => (
              <div key={item.name} className="flex items-start gap-2.5">
                {item.ready
                  ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  : <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />}
                <div>
                  <p className="text-sm font-medium text-slate-800">{item.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.details}</p>
                </div>
              </div>
            ))}
          </div>
          <Link href="/admin/acquisition/settings" className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
            Manage connections <ArrowRight size={15} />
          </Link>
        </section>
      </div>

      <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        <MapPin size={16} className="text-slate-500" aria-hidden="true" />
        <span>Search coverage: United States · default is all states</span>
        <span className="hidden text-slate-300 sm:inline">·</span>
        <Link href="/founding-sellers" className="inline-flex items-center gap-1 font-semibold text-[#27456b] hover:underline">
          Seller application page <ArrowUpRight size={15} />
        </Link>
      </footer>
    </div>
  );
}
