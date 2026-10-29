import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { EmptyState, PageHeader, Pagination } from "@/components/ui";

export const metadata: Metadata = { title: "Audit log" };
const PAGE = 50;

export default async function AdminAudit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim() ?? "";
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const where: Prisma.AuditLogWhereInput = q ? { OR: [{ action: { contains: q, mode: "insensitive" } }, { entityType: { contains: q, mode: "insensitive" } }, { entityId: q }, { actor: { email: { contains: q, mode: "insensitive" } } }] } : {};
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { actor: { select: { email: true, role: true } } } }),
    db.auditLog.count({ where }),
  ]);
  return (
    <div>
      <PageHeader title="Audit log" description="Every sensitive admin, vendor and payment action is recorded here." />
      <form className="mb-4 flex gap-2" role="search">
        <input name="q" defaultValue={q} className="input max-w-sm" placeholder="Action, entity, ID or email" aria-label="Search audit log" />
        <button className="rounded-lg bg-ink px-4 text-sm text-white">Search</button>
      </form>
      {logs.length === 0 ? <EmptyState title="No entries" /> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>{logs.map((l) => (
            <tr key={l.id}>
              <td className="whitespace-nowrap text-muted">{dateFmt(l.createdAt, true)}</td>
              <td>{l.actor ? <>{l.actor.email}<div className="text-xs text-muted">{l.actor.role.toLowerCase()}</div></> : <span className="text-muted">system</span>}</td>
              <td className="font-mono text-xs">{l.action}</td>
              <td className="text-xs">{l.entityType}<div className="font-mono text-muted">{l.entityId}</div></td>
              <td className="max-w-80"><code className="block truncate text-xs" title={l.metadata ? JSON.stringify(l.metadata) : undefined}>{l.metadata ? JSON.stringify(l.metadata) : ""}</code></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE))} hrefFor={(p) => `/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} />
    </div>
  );
}
