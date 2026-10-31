import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { CompleteRefundForm, SettleBookingForm, StartBookingRefundForm } from "./finance-forms";

/** Admin finance actions on a booking page: refunds and the stylist settlement. */
export async function BookingFinancePanel({ bookingId, status, paymentStatus }: { bookingId: string; status: string; paymentStatus: string }) {
  const settlement = await db.settlement.findUnique({ where: { bookingId }, select: { netRials: true, status: true, salonCommissionPercent: true } });
  return (
    <div className="space-y-3 border-t border-border pt-4" data-testid="booking-finance">
      <h3 className="text-sm font-bold">امور مالی</h3>
      {settlement ? (
        <p className="text-xs text-muted" data-testid="settlement-info">
          تسویه آرایشگر: {formatMoney(settlement.netRials)} ({settlement.status === "PAID" ? "پرداخت‌شده" : "در انتظار پرداخت"}، سهم سالن {settlement.salonCommissionPercent}٪)
        </p>
      ) : (
        status === "COMPLETED" && paymentStatus === "PAID" && <SettleBookingForm id={bookingId} />
      )}
      {paymentStatus === "PAID" && !settlement && <StartBookingRefundForm id={bookingId} />}
      {paymentStatus === "REFUND_PENDING" && <CompleteRefundForm kind="booking" id={bookingId} />}
    </div>
  );
}
