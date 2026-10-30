import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { listUsers } from "@/lib/users/queries";
import { ROLES, STATUS_LABELS, STATUSES, userListQuerySchema } from "@/lib/users/schema";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Pagination } from "@/components/admin/pagination";
import { ButtonLink, Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "کاربران", robots: { index: false } };

const select = "h-10 rounded-xl border border-border bg-surface px-2 text-sm";

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/users");
  if (forbidden) return <Forbidden />;
  const raw = await searchParams;
  const q = userListQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const { rows, total, pages } = await listUsers(q);
  const params = { q: q.q, role: q.role ?? "", status: q.status ?? "", deleted: q.deleted };
  return (
    <>
      <AdminPageHeader title="کاربران" description={`${toPersianDigits(String(total))} کاربر`}>
        <ButtonLink href="/admin/users/new" size="sm">
          <UserPlus className="h-4 w-4" aria-hidden />
          کاربر جدید
        </ButtonLink>
      </AdminPageHeader>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2" role="search" data-testid="user-filters">
        <label className="min-w-40 flex-1 space-y-1 text-sm">
          <span className="block">جستجو (نام یا موبایل)</span>
          <input name="q" defaultValue={q.q} maxLength={50} className="h-10 w-full rounded-xl border border-border bg-surface px-3" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">نقش</span>
          <select name="role" defaultValue={q.role ?? ""} className={select}>
            <option value="">همه</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={q.status ?? ""} className={select}>
            <option value="">همه</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">حذف‌شده‌ها</span>
          <select name="deleted" defaultValue={q.deleted} className={select}>
            <option value="exclude">نمایش نده</option>
            <option value="include">همراه بقیه</option>
            <option value="only">فقط حذف‌شده‌ها</option>
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      <Card className="p-0">
        <ul className="divide-y divide-border" data-testid="user-list">
          {rows.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4" data-testid="user-row">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-accent-text">
                  {u.name}
                </Link>
                <p className="text-xs text-muted" dir="ltr">
                  {toPersianDigits(u.phone)}
                </p>
              </div>
              <span className="text-sm">{ROLE_LABELS[u.role]}</span>
              {u.deletedAt ? <StatusPill on={false} offLabel="حذف‌شده" /> : <StatusPill on={u.status === "ACTIVE"} onLabel="فعال" offLabel="غیرفعال" />}
              <span className="w-full text-xs text-muted sm:w-auto">آخرین ورود: {u.lastLoginAt ? formatJalaliDateTime(u.lastLoginAt) : "هرگز"}</span>
            </li>
          ))}
          {rows.length === 0 && <li className="p-4 text-sm text-muted">کاربری پیدا نشد.</li>}
        </ul>
      </Card>
      <Pagination page={q.page} pages={pages} base="/admin/users" params={params} />
    </>
  );
}
