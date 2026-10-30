import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getProductForAdmin, listProductCategoriesForAdmin } from "@/lib/catalog/queries";
import { deleteProductAction } from "@/lib/catalog/actions";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CatalogImages } from "@/components/admin/catalog-images";
import { ConfirmStateForm } from "@/components/admin/confirm-state-form";
import { Card } from "@/components/ui/card";
import { ProductForm } from "../../../catalog/item-forms";

export const metadata: Metadata = { title: "ویرایش محصول", robots: { index: false } };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/shop/products/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [p, cats] = await Promise.all([getProductForAdmin(id), listProductCategoriesForAdmin()]);
  if (!p) notFound();
  return (
    <>
      <AdminPageHeader title={`ویرایش: ${p.name}`}>
        <div className="flex flex-wrap items-center gap-3">
          {p.isActive && (
            <Link href={`/shop/${p.slug}`} target="_blank" className="text-sm text-accent-text underline underline-offset-4">
              مشاهده در فروشگاه
            </Link>
          )}
          <ConfirmStateForm action={deleteProductAction} fields={{ id: p.id }} label="حذف" variant="danger" confirmText={`محصول «${p.name}» حذف شود؟`} />
        </div>
      </AdminPageHeader>
      <div className="space-y-6">
        <Card>
          <ProductForm
            product={{ id: p.id, categoryId: p.categoryId, name: p.name, slug: p.slug, description: p.description, priceRials: p.priceRials.toString(), stock: p.stock, isActive: p.isActive }}
            categories={cats.map((c) => ({ id: c.id, name: c.name }))}
          />
        </Card>
        <CatalogImages ownerKind="product" ownerId={p.id} images={p.images} />
      </div>
    </>
  );
}
