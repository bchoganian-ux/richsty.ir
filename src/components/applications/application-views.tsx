import Link from "next/link";
import { getApplication, listApplications } from "@/lib/applications/queries";
import { specialtiesOf } from "@/lib/applications/service";
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUSES, type ApplicationStatusName } from "@/lib/applications/schema";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApplicationReview } from "./application-forms";

const TONE: Record<ApplicationStatusName, string> = {
  NEW: "bg-accent text-accent-fg",
  REVIEWING: "bg-surface-2 text-text",
  APPROVED: "bg-success-bg text-success",
  REJECTED: "bg-danger-bg text-danger",
};
export function ApplicationStatusBadge({ status }: { status: ApplicationStatusName }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs ${TONE[status]}`} data-testid="application-status">
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}

/** List shared by /admin/applications and /stylist/senior/applications. */
export async function ApplicationList({ base, q }: { base: string; q: { status?: ApplicationStatusName; page: number } }) {
  const { rows, pages } = await listApplications(q);
  return (
    <>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={q.status ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
            <option value="">همه</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card className="text-sm text-muted" data-testid="applications-empty">درخواستی پیدا نشد.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border" data-testid="application-list">
            {rows.map((a) => (
              <li key={a.id} data-testid="application-row">
                <Link href={`${base}/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-surface-2">
                  <span className="font-medium">{a.name}</span>
                  <span className="flex-1 text-xs text-muted">
                    {toPersianDigits(String(a.yearsExperience))} سال سابقه · {formatJalaliDateTime(a.createdAt)}
                    {a._count.photos > 0 && ` · ${toPersianDigits(String(a._count.photos))} عکس`}
                  </span>
                  <ApplicationStatusBadge status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination page={q.page} pages={pages} base={base} params={{ status: q.status }} />
    </>
  );
}

/** Detail + decision controls. `admin` adds the link to the created user account. */
export async function ApplicationDetail({ id, base, admin }: { id: string; base: string; admin: boolean }) {
  const a = await getApplication(id);
  if (!a) return null;
  const specialties = specialtiesOf(a.specialties);
  return (
    <div className="space-y-4" data-testid="application-detail">
      <Card>
        <dl className="divide-y divide-border text-sm">
          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">وضعیت</dt><dd><ApplicationStatusBadge status={a.status} /></dd></div>
          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">نام</dt><dd>{a.name}</dd></div>
          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">موبایل</dt><dd dir="ltr">{toPersianDigits(a.phone)}</dd></div>
          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">سابقه</dt><dd>{toPersianDigits(String(a.yearsExperience))} سال</dd></div>
          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">ثبت</dt><dd>{formatJalaliDateTime(a.createdAt)}</dd></div>
          {a.decidedAt && (
            <div className="flex justify-between gap-2 py-2">
              <dt className="text-muted">آخرین تصمیم</dt>
              <dd>
                {formatJalaliDateTime(a.decidedAt)}
                {a.decidedBy && ` · ${a.decidedBy.name}`}
              </dd>
            </div>
          )}
        </dl>
      </Card>
      <Card className="space-y-2">
        <h2 className="font-bold">تخصص‌ها</h2>
        <ul className="flex flex-wrap gap-2 text-sm">
          {specialties.map((s) => (
            <li key={s.id} className="rounded-full border border-border px-3 py-1">{s.name}</li>
          ))}
        </ul>
        <h2 className="pt-2 font-bold">مدارک و سوابق</h2>
        <p className="whitespace-pre-line text-sm">{a.description}</p>
      </Card>
      {a.photos.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-bold">نمونه‌کارها (خصوصی)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {a.photos.map((p) => (
              <a key={p.id} href={`/applications/photos/${p.id}`} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- private image behind an authorization check */}
                <img src={`/applications/photos/${p.id}?size=thumb`} alt={`نمونه‌کار ${a.name}`} className="aspect-square w-full object-cover" data-testid="application-photo" />
              </a>
            ))}
          </div>
        </Card>
      )}
      {a.internalNote && (
        <Card className="space-y-1">
          <h2 className="font-bold">یادداشت داخلی</h2>
          <p className="whitespace-pre-line text-sm text-muted" data-testid="application-note">{a.internalNote}</p>
        </Card>
      )}
      {a.createdUser && (
        <Card className="space-y-1 text-sm" data-testid="application-account">
          <h2 className="font-bold">حساب آرایشگر ساخته شد</h2>
          <p>
            {admin ? (
              <Link href={`/admin/users/${a.createdUser.id}`} className="text-accent-text underline underline-offset-4">{a.createdUser.name}</Link>
            ) : (
              a.createdUser.name
            )}
            {" · "}
            {a.createdUser.teamMember?.isPublished ? "پروفایل در صفحه تیم منتشر شده است." : "پروفایل تیم هنوز منتشر نشده است."}
          </p>
        </Card>
      )}
      <Card className="space-y-3">
        <h2 className="font-bold">تصمیم</h2>
        {a.status === "APPROVED" && a.createdUser?.teamMember?.isPublished ? (
          <p className="text-sm text-muted">این درخواست تأیید شده و کاری باقی نمانده است.</p>
        ) : (
          <ApplicationReview id={a.id} status={a.status} published={a.createdUser ? !!a.createdUser.teamMember?.isPublished : null} />
        )}
      </Card>
      <Link href={base} className="text-sm text-accent-text underline underline-offset-4">بازگشت به فهرست</Link>
    </div>
  );
}
