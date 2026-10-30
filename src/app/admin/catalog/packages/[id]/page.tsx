import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getPackageForAdmin, listServiceOptions } from "@/lib/catalog/queries";
import { deletePackageAction } from "@/lib/catalog/actions";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CatalogImages } from "@/components/admin/catalog-images";
import { ConfirmStateForm } from "@/components/admin/confirm-state-form";
import { Card } from "@/components/ui/card";
import { PackageForm } from "../../item-forms";

export const metadata: Metadata = { title: "ویرایش پکیج", robots: { index: false } };

export default async function EditPackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/catalog/packages/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [p, services] = await Promise.all([getPackageForAdmin(id), listServiceOptions()]);
  if (!p) notFound();
  return (
    <>
      <AdminPageHeader title={`ویرایش: ${p.name}`}>
        <div className="flex flex-wrap items-center gap-3">
          {p.isActive && (
            <Link href={`/packages/${p.slug}`} target="_blank" className="text-sm text-accent-text underline underline-offset-4">
              مشاهده در سایت
            </Link>
          )}
          <ConfirmStateForm action={deletePackageAction} fields={{ id: p.id }} label="حذف" variant="danger" confirmText={`پکیج «${p.name}» حذف شود؟`} />
        </div>
      </AdminPageHeader>
      <div className="space-y-6">
        <Card>
          <PackageForm
            pkg={{ id: p.id, name: p.name, slug: p.slug, description: p.description, priceRials: p.priceRials.toString(), durationMin: p.durationMin, isActive: p.isActive, isBookable: p.isBookable, serviceIds: p.services.map((s) => s.serviceId) }}
            services={services}
          />
        </Card>
        <CatalogImages ownerKind="package" ownerId={p.id} images={p.images} />
      </div>
    </>
  );
}
