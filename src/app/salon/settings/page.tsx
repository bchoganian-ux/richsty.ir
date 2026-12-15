import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { Card } from "@/components/ui/card";
import { SalonSettingsForm } from "./salon-settings-form";

export const metadata: Metadata = { title: "تنظیمات سالن", robots: { index: false } };

export default async function SalonSettingsPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon/settings");
  const data = await getSalonOwnerDashboard(user.id);
  if (!data) return <Card>سالن پیدا نشد.</Card>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">تنظیمات و مشخصات سالن</h1>
        <p className="mt-1 text-sm text-muted">اطلاعات عمومی سالن شما در صفحه اختصاصی و لیست آرایشگاه‌های مشهد نمایش داده می‌شود.</p>
      </div>
      <Card>
        <SalonSettingsForm salon={data.salon} />
      </Card>
    </div>
  );
}
