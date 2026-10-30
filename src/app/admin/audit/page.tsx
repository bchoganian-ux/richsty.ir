import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listAuditActions, listAuditLogs } from "@/lib/users/queries";
import { auditQuerySchema } from "@/lib/users/schema";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "گزارش رویدادها", robots: { index: false } };

const input = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm";

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/audit");
  if (forbidden) return <Forbidden />;
  const raw = await searchParams;
  const q = auditQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const [{ rows, total, pages }, actions] = await Promise.all([listAuditLogs(q), listAuditActions()]);
  return (
    <>
      <AdminPageHeader title="گزارش رویدادها" description={`${toPersianDigits(String(total))} رویداد. تاریخ‌ها به وقت تهران.`} />
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" role="search" data-testid="audit-filters">
        <label className="space-y-1 text-sm">
          <span className="block">نوع رویداد</span>
          <select name="action" defaultValue={q.action} className={input} dir="ltr">
            <option value="">همه</option>
            {[...new Set(actions.map((a) => `${a.split(".")[0]}.`))].map((p) => (
              <option key={p} value={p}>
                {p}*
              </option>
            ))}
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">انجام‌دهنده (نام یا موبایل)</span>
          <input name="actor" defaultValue={q.actor} maxLength={50} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">از تاریخ (میلادی)</span>
          <input type="date" name="from" defaultValue={q.from} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">تا تاریخ (میلادی)</span>
          <input type="date" name="to" defaultValue={q.to} className={input} />
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      <Card className="p-0">
        <ul className="divide-y divide-border text-sm" data-testid="audit-list">
          {rows.map((r) => (
            <li key={r.id} className="space-y-1 p-3" data-testid="audit-row">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span dir="ltr" className="font-mono text-xs">
                  {r.action}
                </span>
                <span className="text-xs text-muted">{formatJalaliDateTime(r.createdAt)}</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>
                  انجام‌دهنده:{" "}
                  {r.actor ? (
                    <Link href={`/admin/users/${r.actor.id}`} className="text-accent-text">
                      {r.actor.name}
                    </Link>
                  ) : (
                    "سیستم / مهمان"
                  )}
                </span>
                {r.targetType && (
                  <span dir="ltr">
                    {r.targetType}
                    {r.targetId ? `:${r.targetId}` : ""}
                  </span>
                )}
                {r.ip && <span dir="ltr">IP {r.ip}</span>}
              </div>
              {r.meta != null && (
                <pre dir="ltr" className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-surface-2 p-2 text-xs">
                  {JSON.stringify(r.meta)}
                </pre>
              )}
            </li>
          ))}
          {rows.length === 0 && <li className="p-4 text-muted">رویدادی پیدا نشد.</li>}
        </ul>
      </Card>
      <Pagination page={q.page} pages={pages} base="/admin/audit" params={{ action: q.action, actor: q.actor, from: q.from, to: q.to }} />
    </>
  );
}
