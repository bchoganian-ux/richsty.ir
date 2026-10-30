import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listBookingsForStylist } from "@/lib/booking/queries";
import { getBookingSettings } from "@/lib/booking/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { BookingList } from "@/components/booking/booking-list";

export const metadata: Metadata = { title: "نوبت‌های من", robots: { index: false } };

export default async function StylistBookingsPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist/bookings");
  if (forbidden) return <Forbidden />;
  const scope = (await searchParams).scope === "all" ? "all" : "open";
  const [rows, s] = await Promise.all([listBookingsForStylist(user.id, scope), getBookingSettings()]);
  return (
    <>
      <AdminPageHeader title="نوبت‌های من" description="فقط نوبت‌هایی که به شما سپرده شده‌اند.">
        <Link href={scope === "open" ? "/stylist/bookings?scope=all" : "/stylist/bookings"} className="text-sm text-accent-text underline underline-offset-4">
          {scope === "open" ? "نمایش همه (شامل گذشته)" : "فقط نوبت‌های باز"}
        </Link>
      </AdminPageHeader>
      <BookingList rows={rows} base="/stylist/bookings" show="customer" unit={s.priceDisplayUnit} empty="نوبتی برای نمایش وجود ندارد." />
    </>
  );
}
