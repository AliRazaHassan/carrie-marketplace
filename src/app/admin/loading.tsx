export default function AdminLoading() {
  return (
    <section aria-label="Loading admin page" aria-busy="true" className="space-y-5 p-2">
      <p role="status" className="text-sm font-medium text-current">Loading dashboard…</p>
      <div className="h-8 w-48 rounded-lg bg-slate-400/20" aria-hidden="true" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map((n) => <div key={n} className="h-24 rounded-xl bg-slate-400/20" />)}
      </div>
      <div className="h-64 rounded-xl bg-slate-400/15" aria-hidden="true" />
    </section>
  );
}
