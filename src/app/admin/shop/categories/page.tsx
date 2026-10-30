import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listProductCategoriesForAdmin } from "@/lib/catalog/queries";
import { deleteProductCategoryAction, moveProductCategoryAction } from "@/lib/catalog/actions";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton, MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { CategoryForm } from "../../catalog/category-form";

export const metadata: Metadata = { title: "دسته محصولات", robots: { index: false } };

export default async function ProductCategoriesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/shop/categories");
  if (forbidden) return <Forbidden />;
  const cats = await listProductCategoriesForAdmin();
  return (
    <>
      <AdminPageHeader title="دسته‌بندی محصولات" description="دسته‌های فعال در فروشگاه نمایش داده می‌شوند." />
      <Card className="space-y-3 p-4">
        {cats.length === 0 && <p className="text-sm text-muted">هنوز دسته‌ای ندارد.</p>}
        {cats.map((c, idx) => (
          <div key={c.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="category-row">
            <MoveButtons id={c.id} action={moveProductCategoryAction} first={idx === 0} last={idx === cats.length - 1} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{c.name}</span>
                <StatusPill on={c.isActive} onLabel="فعال" offLabel="غیرفعال" />
                <span className="text-xs text-muted">{toPersianDigits(String(c._count.products))} محصول</span>
              </div>
              <CategoryForm kind="product" category={c} />
            </div>
            <ConfirmDeleteButton id={c.id} label={c.name} action={deleteProductCategoryAction} />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن دسته</summary>
        <div className="mt-4">
          <CategoryForm kind="product" />
        </div>
      </details>
    </>
  );
}
