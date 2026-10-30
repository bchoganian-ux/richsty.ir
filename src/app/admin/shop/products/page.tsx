import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { getPriceUnit, listProductCategoriesForAdmin, listProductsForAdmin } from "@/lib/catalog/queries";
import { moveProductAction } from "@/lib/catalog/actions";
import { formatMoney } from "@/lib/money";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { ProductForm } from "../../catalog/item-forms";

export const metadata: Metadata = { title: "محصولات", robots: { index: false } };

export default async function AdminProductsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/shop/products");
  if (forbidden) return <Forbidden />;
  const [products, cats, unit] = await Promise.all([listProductsForAdmin(), listProductCategoriesForAdmin(), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="محصولات فروشگاه" description="موجودی خالی یعنی نامحدود. محصولات به آرایشگر خاصی وابسته نیستند." />
      <Card className="space-y-3 p-4">
        {products.length === 0 && <p className="text-sm text-muted">هنوز محصولی تعریف نشده است.</p>}
        {products.map((p, idx) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3" data-testid="product-row">
            <MoveButtons id={p.id} action={moveProductAction} first={idx === 0} last={idx === products.length - 1} />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/shop/products/${p.id}`} className="font-medium hover:text-accent-text">
                {p.name}
              </Link>
              <p className="text-xs text-muted">
                {p.category?.name ?? "بدون دسته"} · {formatMoney(p.priceRials, unit)} · موجودی: {p.stock === null ? "نامحدود" : toPersianDigits(String(p.stock))}
              </p>
            </div>
            <StatusPill on={p.isActive} onLabel="فعال" offLabel="غیرفعال" />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">محصول جدید</summary>
        <div className="mt-4">
          <ProductForm categories={cats.map((c) => ({ id: c.id, name: c.name }))} />
        </div>
      </details>
    </>
  );
}
