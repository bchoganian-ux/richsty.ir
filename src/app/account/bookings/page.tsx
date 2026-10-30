import type { Metadata } from "next";
import { CalendarPlus } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { listBookingsForCustomer } from "@/lib/booking/queries";
import { getBookingSettings } from "@/lib/booking/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { BookingList } from "@/components/booking/booking-list";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "نوبت‌های من", robots: { index: false } };

export default async function MyBookingsPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account/bookings");
  if (forbidden) return <Forbidden />;
  const [rows, s] = await Promise.all([listBookingsForCustomer(user.id), getBookingSettings()]);
  return (
    <>
      <AdminPageHeader title="نوبت‌های من">
        <ButtonLink href="/book" size="sm">
          <CalendarPlus className="h-4 w-4" aria-hidden />
          رزرو نوبت جدید
        </ButtonLink>
      </AdminPageHeader>
      <BookingList rows={rows} base="/account/bookings" show="stylist" unit={s.priceDisplayUnit} empty="هنوز نوبتی رزرو نکرده‌اید." />
    </>
  );
}
