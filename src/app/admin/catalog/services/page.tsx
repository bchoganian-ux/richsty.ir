import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listServiceCategoriesForAdmin, listServicesForAdmin, getPriceUnit } from "@/lib/catalog/queries";
import { moveServiceAction } from "@/lib/catalog/actions";
import { formatDuration, formatMoney } from "@/lib/money";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { ServiceForm } from "../item-forms";

export const metadata: Metadata = { title: "خدمات", robots: { index: false } };

export default async function AdminServicesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/catalog/services");
  if (forbidden) return <Forbidden />;
  const [services, cats, unit] = await Promise.all([listServicesForAdmin(), listServiceCategoriesForAdmin(), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="خدمات" description="قیمت‌ها به ریال ذخیره می‌شوند. فقط خدمات فعال در سایت دیده می‌شوند؛ رزرو آنلاین فقط برای خدمات «قابل رزرو» با آرایشگر انتخاب‌شده ممکن است." />
      <Card className="space-y-3 p-4">
        {services.length === 0 && <p className="text-sm text-muted">هنوز خدمتی تعریف نشده است.</p>}
        {services.map((s, idx) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3" data-testid="service-row">
            <MoveButtons id={s.id} action={moveServiceAction} first={idx === 0} last={idx === services.length - 1} />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/catalog/services/${s.id}`} className="font-medium hover:text-accent-text">
                {s.name}
              </Link>
              <p className="text-xs text-muted">
                {s.category?.name ?? "بدون دسته"} · {s.priceRials == null ? "قیمت تعیین نشده" : formatMoney(s.priceRials, unit)} · {s.durationMin == null ? "مدت تعیین نشده" : formatDuration(s.durationMin)} · {toPersianDigits(String(s._count.stylists))} آرایشگر
              </p>
            </div>
            <StatusPill on={s.isActive} onLabel="فعال" offLabel="غیرفعال" />
            {s.isActive && !s.isBookable && <StatusPill on={false} offLabel="غیرقابل رزرو" />}
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">خدمت جدید</summary>
        <div className="mt-4">
          <ServiceForm categories={cats.map((c) => ({ id: c.id, name: c.name }))} />
        </div>
      </details>
    </>
  );
}
