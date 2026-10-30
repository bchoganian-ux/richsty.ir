import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listServiceCategoriesForAdmin } from "@/lib/catalog/queries";
import { deleteServiceCategoryAction, moveServiceCategoryAction } from "@/lib/catalog/actions";
import { CategoryIcon } from "@/lib/catalog/icons";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton, MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "دسته خدمات", robots: { index: false } };

export default async function ServiceCategoriesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/catalog/categories");
  if (forbidden) return <Forbidden />;
  const cats = await listServiceCategoriesForAdmin();
  return (
    <>
      <AdminPageHeader title="دسته‌بندی خدمات" description="دسته‌های فعال با آیکون در صفحه خدمات و صفحه اصلی نمایش داده می‌شوند." />
      <Card className="space-y-3 p-4">
        {cats.length === 0 && <p className="text-sm text-muted">هنوز دسته‌ای ندارد.</p>}
        {cats.map((c, idx) => (
          <div key={c.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="category-row">
            <MoveButtons id={c.id} action={moveServiceCategoryAction} first={idx === 0} last={idx === cats.length - 1} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <CategoryIcon name={c.icon} className="h-4 w-4 text-accent-text" />
                <span className="font-medium">{c.name}</span>
                <StatusPill on={c.isActive} onLabel="فعال" offLabel="غیرفعال" />
                <span className="text-xs text-muted">{toPersianDigits(String(c._count.services))} خدمت</span>
              </div>
              <CategoryForm kind="service" category={c} />
            </div>
            <ConfirmDeleteButton id={c.id} label={c.name} action={deleteServiceCategoryAction} />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن دسته</summary>
        <div className="mt-4">
          <CategoryForm kind="service" />
        </div>
      </details>
    </>
  );
}
