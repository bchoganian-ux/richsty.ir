import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getServiceForAdmin, listServiceCategoriesForAdmin, listStylistOptions } from "@/lib/catalog/queries";
import { deleteServiceAction } from "@/lib/catalog/actions";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CatalogImages } from "@/components/admin/catalog-images";
import { ConfirmStateForm } from "@/components/admin/confirm-state-form";
import { Card } from "@/components/ui/card";
import { ServiceForm, StylistsForm } from "../../item-forms";

export const metadata: Metadata = { title: "ویرایش خدمت", robots: { index: false } };

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/catalog/services/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [s, cats, stylists] = await Promise.all([getServiceForAdmin(id), listServiceCategoriesForAdmin(), listStylistOptions()]);
  if (!s) notFound();
  return (
    <>
      <AdminPageHeader title={`ویرایش: ${s.name}`}>
        <div className="flex flex-wrap items-center gap-3">
          {s.isActive && (
            <Link href={`/services/${s.slug}`} target="_blank" className="text-sm text-accent-text underline underline-offset-4">
              مشاهده در سایت
            </Link>
          )}
          <ConfirmStateForm action={deleteServiceAction} fields={{ id: s.id }} label="حذف" variant="danger" confirmText={`خدمت «${s.name}» حذف شود؟`} />
        </div>
      </AdminPageHeader>
      <div className="space-y-6">
        <Card>
          <ServiceForm
            service={{ id: s.id, categoryId: s.categoryId, name: s.name, slug: s.slug, description: s.description, icon: s.icon, priceRials: s.priceRials?.toString() ?? null, durationMin: s.durationMin, isActive: s.isActive, isBookable: s.isBookable, isFeatured: s.isFeatured }}
            categories={cats.map((c) => ({ id: c.id, name: c.name }))}
          />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-bold">آرایشگرهای ارائه‌دهنده</h2>
          <StylistsForm serviceId={s.id} stylists={stylists} selected={s.stylists.map((x) => x.stylistId)} />
        </Card>
        <CatalogImages ownerKind="service" ownerId={s.id} images={s.images} />
      </div>
    </>
  );
}
