import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { getPriceUnit, listPackagesForAdmin, listServiceOptions } from "@/lib/catalog/queries";
import { movePackageAction } from "@/lib/catalog/actions";
import { packageDuration } from "@/lib/catalog/service";
import { formatDuration, formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { PackageForm } from "../item-forms";

export const metadata: Metadata = { title: "پکیج‌ها", robots: { index: false } };

export default async function AdminPackagesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/catalog/packages");
  if (forbidden) return <Forbidden />;
  const [pkgs, services, unit] = await Promise.all([listPackagesForAdmin(), listServiceOptions(), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="پکیج‌ها" description="مجموعه‌ای از خدمات با یک قیمت. مدت پکیج اگر خالی بماند، جمع مدت خدمات است." />
      <Card className="space-y-3 p-4">
        {pkgs.length === 0 && <p className="text-sm text-muted">هنوز پکیجی تعریف نشده است.</p>}
        {pkgs.map((p, idx) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3" data-testid="package-row">
            <MoveButtons id={p.id} action={movePackageAction} first={idx === 0} last={idx === pkgs.length - 1} />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/catalog/packages/${p.id}`} className="font-medium hover:text-accent-text">
                {p.name}
              </Link>
              <p className="text-xs text-muted">
                {formatMoney(p.priceRials, unit)} · {(() => { const d = packageDuration(p); return d == null ? "مدت تعیین نشده" : formatDuration(d); })()} · {p.services.map((s) => s.service.name).join("، ")}
              </p>
            </div>
            <StatusPill on={p.isActive} onLabel="فعال" offLabel="غیرفعال" />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">پکیج جدید</summary>
        <div className="mt-4">
          <PackageForm services={services} />
        </div>
      </details>
    </>
  );
}
