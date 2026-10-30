import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listPagesForAdmin } from "@/lib/cms/content-queries";
import { PAGE_KIND_LABELS } from "@/lib/cms/content-schema";
import { publicPagePath } from "@/lib/cms/paths";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { NewPageForm } from "./new-page-form";

export const metadata: Metadata = { title: "صفحه‌ها", robots: { index: false } };

export default async function AdminPagesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/pages");
  if (forbidden) return <Forbidden />;
  const pages = await listPagesForAdmin();
  return (
    <>
      <AdminPageHeader title="صفحه‌ها" description="درباره ما، تماس با ما، قوانین و صفحه‌های دلخواه. صفحه‌های منتشرنشده برای بازدیدکننده‌ها پیدا نمی‌شوند (۴۰۴)." />
      <Card className="p-0">
        <ul className="divide-y divide-border" data-testid="admin-page-list">
          {pages.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/pages/${p.id}`} className="font-medium hover:text-accent-text">
                  {p.title}
                </Link>
                <p className="mt-0.5 text-xs text-muted" dir="ltr">
                  {publicPagePath(p)}
                </p>
              </div>
              <span className="text-xs text-muted">{PAGE_KIND_LABELS[p.kind]}</span>
              <StatusPill on={p.isPublished} />
            </li>
          ))}
          {pages.length === 0 && <li className="p-4 text-sm text-muted">هنوز صفحه‌ای ندارد.</li>}
        </ul>
      </Card>
      <details className="mt-6 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">صفحه جدید</summary>
        <div className="mt-4">
          <NewPageForm />
        </div>
      </details>
    </>
  );
}
