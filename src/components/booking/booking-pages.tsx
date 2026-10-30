import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { requireRolePage } from "@/lib/auth/guard";
import { getBookingForViewer, getBookingSettings } from "@/lib/booking/service";
import { Forbidden } from "@/components/forbidden";
import { BookingDetail } from "./booking-detail";

/**
 * Booking detail for one role area. A booking the viewer may not see is a 404
 * (same answer as a missing one, so ids cannot be probed).
 */
export async function BookingDetailPage({ id, role, base, photoFailed }: { id: string; role: Role; base: string; photoFailed?: boolean }) {
  const { user, forbidden } = await requireRolePage([role], `${base}/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [data, settings] = await Promise.all([getBookingForViewer(id, { id: user.id, role: user.role }), getBookingSettings()]);
  if (!data) notFound();
  return (
    <BookingDetail
      data={data}
      unit={settings.priceDisplayUnit}
      back={base}
      customerConfirmRequired={settings.customerConfirmRequired}
      notice={photoFailed ? "رزرو ثبت شد ولی عکس بارگذاری نشد. می‌توانید دوباره از همین صفحه عکس اضافه کنید." : undefined}
    />
  );
}
