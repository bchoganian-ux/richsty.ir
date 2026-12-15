import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { toggleSalonServiceAction } from "@/lib/salons/actions";
import { db } from "@/lib/db";
import { formatDuration, formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SalonServiceForm } from "./service-form";

export const metadata: Metadata = { title: "خدمات سالن", robots: { index: false } };

export default async function SalonServicesPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon/services");
  const data = await getSalonOwnerDashboard(user.id);
  if (!data) return <Card>سالن پیدا نشد.</Card>;

  const categories = await db.serviceCategory.findMany({
    where: { isActive: true, OR: [{ gender: null }, { gender: data.salon.gender }] },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">خدمات و تعرفه‌های سالن</h1>
        <p className="mt-1 text-sm text-muted">خدمات اختصاصی سالن خود را تعریف کنید؛ مشتریان می‌توانند به‌صورت آنلاین برای این خدمات وقت رزرو کنند.</p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">افزودن خدمت جدید</h2>
        <SalonServiceForm categories={categories} />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">لیست خدمات سالن ({data.salon.services.length.toLocaleString("fa-IR")})</h2>
        {data.salon.services.length === 0 ? (
          <p className="text-sm text-muted">هنوز خدمتی برای این سالن ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-border">
            {data.salon.services.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-bold">
                    {s.name}
                    {!s.isActive && <span className="ms-2 rounded bg-surface-2 px-2 py-0.5 text-xs text-muted">غیرفعال</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {s.priceRials != null ? formatMoney(s.priceRials, "TOMAN") : "قیمت تعیین نشده"} ·{" "}
                    {s.durationMin != null ? formatDuration(s.durationMin) : "مدت تعیین نشده"} ·{" "}
                    {s._count.stylists.toLocaleString("fa-IR")} آرایشگر
                  </p>
                </div>
                <form action={toggleSalonServiceAction}>
                  <input type="hidden" name="serviceId" value={s.id} />
                  <Button type="submit" size="sm" variant="secondary">
                    {s.isActive ? "غیرفعال کردن" : "فعال کردن"}
                  </Button>
                </form>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
