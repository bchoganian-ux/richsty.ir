import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { requireRolePage } from "@/lib/auth/guard";
import { getBookingForViewer, getBookingSettings } from "@/lib/booking/service";
import { Forbidden } from "@/components/forbidden";
import { BookingDetail } from "./booking-detail";
import { onlinePaymentEnabled } from "@/lib/payments/service";

/**
 * Booking detail for one role area. A booking the viewer may not see is a 404
 * (same answer as a missing one, so ids cannot be probed).
 */
export async function BookingDetailPage({ id, role, base, photoFailed, payment }: { id: string; role: Role; base: string; photoFailed?: boolean; payment?: string }) {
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
      onlinePayment={onlinePaymentEnabled()}
      notice={photoFailed ? "رزرو ثبت شد ولی عکس بارگذاری نشد. می‌توانید دوباره از همین صفحه عکس اضافه کنید." : paymentNotice(payment)}
    />
  );
}

/** Message after returning from the payment page (?payment=...). The status shown on the page is the source of truth. */
export function paymentNotice(p?: string) {
  if (p === "verified" || p === "already") return undefined;
  if (p === "cancelled") return "پرداخت لغو شد. می‌توانید دوباره پرداخت کنید.";
  if (p === "failed" || p === "unknown") return "پرداخت تأیید نشد. اگر مبلغی از حساب شما کم شده، طبق قوانین درگاه برگشت داده می‌شود؛ در غیر این صورت با مجموعه تماس بگیرید.";
  return undefined;
}
