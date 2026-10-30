import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ScheduleEditor } from "@/components/booking/schedule-page";

export const metadata: Metadata = { title: "برنامه کاری", robots: { index: false } };

export default async function StylistSchedulePage() {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist/schedule");
  if (forbidden) return <Forbidden />;
  return (
    <>
      <AdminPageHeader title="برنامه کاری" description="زمان‌های خالی برای رزرو از همین برنامه ساخته می‌شوند." />
      <ScheduleEditor stylistId={user.id} />
    </>
  );
}
