import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listPortfolioForAdmin } from "@/lib/portfolio/queries";
import { CONSENT_SCOPE_LABELS } from "@/lib/portfolio/service";
import { listServiceCategoriesForAdmin } from "@/lib/catalog/queries";
import { formatJalaliDateTime } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DeleteEntryButton, EntryEditForm, PublishButton, UnpublishButton } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "نمونه‌کارها", robots: { index: false } };

const STATUS_LABELS: Record<string, string> = { DRAFT: "پیش‌نویس", PUBLISHED: "منتشرشده", UNPUBLISHED: "برداشته‌شده", WITHDRAWN: "رضایت لغو شد" };

export default async function AdminPortfolioPage({ searchParams }: { searchParams: Promise<{ status?: string; category?: string }> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/portfolio");
  if (forbidden) return <Forbidden />;
  const sp = await searchParams;
  const [rows, cats] = await Promise.all([listPortfolioForAdmin({ status: sp.status, categoryId: sp.category }), listServiceCategoriesForAdmin()]);
  const categories = cats.map((c) => ({ id: c.id, name: c.name }));
  return (
    <>
      <AdminPageHeader title="نمونه‌کارها" description="انتشار فقط با اجازه «انتشار عمومی» مشتری (یا اعلام رضایت ثبت‌شده برای موارد دستی) و تأیید مدیر.">
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/admin/portfolio/new" size="sm">
            نمونه‌کار دستی
          </ButtonLink>
          <Link href="/admin/portfolio/settings" className="text-sm text-accent-text underline underline-offset-4">
            تنظیمات و متن رضایت‌نامه
          </Link>
        </div>
      </AdminPageHeader>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={sp.status ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
            <option value="">همه</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">دسته</span>
          <select name="category" defaultValue={sp.category ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
            <option value="">همه</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card className="text-sm text-muted" data-testid="pf-admin-empty">
          نمونه‌کاری وجود ندارد. با انجام نوبت‌هایی که عکس قبل و بعد دارند، پیش‌نویس‌ها خودکار ساخته می‌شوند.
        </Card>
      ) : (
        <div className="space-y-4" data-testid="pf-admin-list">
          {rows.map((e) => (
            <Card key={e.id} className="space-y-3 p-4" data-testid="pf-row">
              <div className="flex flex-wrap items-start gap-4">
                <div className="flex gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin-only private preview */}
                  <img src={`/admin/portfolio/original/${e.id}?kind=before`} alt="قبل" width={80} height={80} className="h-20 w-20 rounded-lg object-cover" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin-only private preview */}
                  <img src={`/admin/portfolio/original/${e.id}?kind=after`} alt="بعد" width={80} height={80} className="h-20 w-20 rounded-lg object-cover" />
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{e.serviceName}</span>
                    <StatusPill on={e.status === "PUBLISHED"} onLabel={STATUS_LABELS[e.status]} offLabel={STATUS_LABELS[e.status]} />
                    <span className="text-xs text-muted">{e.source === "AUTO" ? "خودکار از نوبت" : "دستی"}</span>
                  </div>
                  <p className="text-xs text-muted">
                    {e.stylist?.name && `${e.stylist.name} · `}
                    {formatJalaliDateTime(e.completedAt)}
                    {e.source === "AUTO" && ` · رضایت: ${e.consent && !e.consent.withdrawnAt ? CONSENT_SCOPE_LABELS[e.consent.scope] : "ندارد"}`}
                  </p>
                  {e.blocker && (
                    <p className="text-xs text-danger" data-testid="pf-blocker">
                      قابل انتشار نیست: {e.blocker}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {e.status === "PUBLISHED" ? <UnpublishButton id={e.id} /> : !e.blocker && <PublishButton id={e.id} />}
                  <DeleteEntryButton id={e.id} />
                </div>
              </div>
              {e.status !== "WITHDRAWN" && <EntryEditForm e={e} categories={categories} />}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
