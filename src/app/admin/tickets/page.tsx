import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { adminTicketQuerySchema, listAdmins, listTicketCategories, listTicketsForAdmin } from "@/lib/support/queries";
import { TICKET_PRIORITIES, TICKET_PRIORITY_LABELS, TICKET_STATUSES, TICKET_STATUS_LABELS } from "@/lib/support/access";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { TicketList } from "@/components/support/ticket-ui";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "تیکت‌ها", robots: { index: false } };

const input = "h-10 w-full rounded-xl border border-border bg-surface px-2 text-sm";

export default async function AdminTicketsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/tickets");
  if (forbidden) return <Forbidden />;
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const q = adminTicketQuerySchema.parse(raw);
  const [{ rows, total, pages }, admins, categories] = await Promise.all([listTicketsForAdmin(q), listAdmins(), listTicketCategories()]);
  return (
    <>
      <AdminPageHeader title="تیکت‌ها" description={`${toPersianDigits(String(total))} تیکت${q.status ? "" : " (بدون بایگانی‌شده‌ها)"}.`}>
        <Link href="/admin/tickets/categories" className="text-sm text-accent-text underline underline-offset-4">
          دسته‌ها
        </Link>
      </AdminPageHeader>
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" role="search" data-testid="ticket-filters">
        <label className="space-y-1 text-sm">
          <span className="block">جستجو (موضوع یا نام مشتری)</span>
          <input name="q" defaultValue={q.q} maxLength={80} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={q.status ?? ""} className={input}>
            <option value="">همه (به‌جز بایگانی)</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TICKET_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">اولویت</span>
          <select name="priority" defaultValue={q.priority ?? ""} className={input}>
            <option value="">همه</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TICKET_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">صف</span>
          <select name="queue" defaultValue={q.queue ?? ""} className={input}>
            <option value="">همه</option>
            <option value="admin">صف مدیر (بدون نوبت)</option>
            <option value="stylist">مربوط به نوبت (آرایشگر)</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">دسته</span>
          <select name="category" defaultValue={q.category ?? ""} className={input}>
            <option value="">همه</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">مسئول</span>
          <select name="assignee" defaultValue={q.assignee ?? ""} className={input}>
            <option value="">همه</option>
            <option value="none">بدون مسئول</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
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
      <TicketList rows={rows} base="/admin/tickets" showCustomer empty="تیکتی پیدا نشد." />
      <Pagination page={q.page} pages={pages} base="/admin/tickets" params={{ q: q.q, status: q.status, priority: q.priority, category: q.category, assignee: q.assignee, queue: q.queue, from: q.from, to: q.to }} />
    </>
  );
}
