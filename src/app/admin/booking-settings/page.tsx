import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getBookingSettings } from "@/lib/booking/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { BookingSettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "تنظیمات رزرو", robots: { index: false } };

export default async function BookingSettingsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/booking-settings");
  if (forbidden) return <Forbidden />;
  const s = await getBookingSettings();
  return (
    <>
      <AdminPageHeader title="تنظیمات رزرو" description="مقادیر فعلی پیش‌فرض‌های پیشنهادی هستند و باید توسط مدیر تأیید شوند. هیچ جریمه یا هزینه‌ای به‌طور خودکار کسر نمی‌شود." />
      <Card className="max-w-2xl">
        <BookingSettingsForm settings={s} />
      </Card>
    </>
  );
}
