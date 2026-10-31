import Link from "next/link";
import type { getBookingForViewer } from "@/lib/booking/service";
import { availableTransitions, PAYMENT_LABELS, STATUS_LABELS, type Party } from "@/lib/booking/state-machine";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatDuration, formatMoney, type PriceUnitName } from "@/lib/money";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { StatusBadge, whenLabel } from "./booking-list";
import { BookingPhotoForm, ManualPaymentForm, TransitionButton } from "./booking-forms";
import { PayButton } from "@/components/payments/pay-button";
import { BookingFinancePanel } from "@/components/finance/booking-finance";
import { ConsentPanel } from "@/components/portfolio/consent-panel";

type Data = NonNullable<Awaited<ReturnType<typeof getBookingForViewer>>>;

const DANGER = new Set(["REJECTED", "CANCELLED", "NO_SHOW"]);

/** Shared booking page for customer, assigned stylist and admin. Buttons come from the transition table. */
export function BookingDetail({ data, unit, back, notice, customerConfirmRequired, onlinePayment }: { data: Data; unit: PriceUnitName; back: string; notice?: string; customerConfirmRequired: boolean; onlinePayment: boolean }) {
  const { booking: b, party } = data;
  const actions = availableTransitions(b.status, party).filter((t) => {
    if (t.to === "RESCHEDULE_REQUESTED") return false; // separate page (needs a new time)
    if (t.from === "IN_PROGRESS") return customerConfirmRequired ? t.to === "AWAITING_FINAL_CONFIRMATION" || party === "ADMIN" : t.to === "COMPLETED";
    return true;
  });
  const canReschedule = availableTransitions(b.status, party).some((t) => t.to === "RESCHEDULE_REQUESTED") && party === "CUSTOMER";
  const canBefore = (party === "CUSTOMER" && ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED"].includes(b.status)) || (party !== "CUSTOMER" && b.status === "IN_PROGRESS");
  const canAfter = party !== "CUSTOMER" && ["IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION"].includes(b.status);
  const reasonFor = (to: string): "required" | "optional" | "none" => (to === "REJECTED" ? "required" : party === "ADMIN" ? "optional" : to === "CANCELLED" || to === "NO_SHOW" ? "optional" : "none");

  return (
    <>
      <AdminPageHeader title={b.itemName} description={whenLabel(b.startsAt)}>
        <Link href={back} className="text-sm text-accent-text underline underline-offset-4">
          بازگشت به فهرست
        </Link>
      </AdminPageHeader>
      {notice && <div className="mb-4"><Alert>{notice}</Alert></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3" data-testid="booking-detail">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={b.status} />
            <span className="text-xs text-muted">پرداخت: {PAYMENT_LABELS[b.paymentStatus]}</span>
          </div>
          <dl className="divide-y divide-border text-sm">
            <div className="flex justify-between gap-2 py-2"><dt className="text-muted">آرایشگر</dt><dd>{b.stylist.name}</dd></div>
            {party !== "CUSTOMER" && (
              <div className="flex justify-between gap-2 py-2"><dt className="text-muted">مشتری</dt><dd>{b.customer.name}{party === "ADMIN" && <span dir="ltr" className="ms-2 text-muted">{toPersianDigits(b.customer.phone)}</span>}</dd></div>
            )}
            <div className="flex justify-between gap-2 py-2"><dt className="text-muted">مدت</dt><dd>{formatDuration(b.durationMin)}</dd></div>
            <div className="flex justify-between gap-2 py-2"><dt className="text-muted">مبلغ (در زمان رزرو)</dt><dd data-testid="booking-price">{formatMoney(b.priceRials, unit)}</dd></div>
            {b.requestedStartsAt && <div className="flex justify-between gap-2 py-2"><dt className="text-muted">زمان پیشنهادی جدید</dt><dd data-testid="requested-time">{whenLabel(b.requestedStartsAt)}</dd></div>}
            {b.arrivedAt && <div className="flex justify-between gap-2 py-2"><dt className="text-muted">ثبت حضور</dt><dd>{formatJalaliDateTime(b.arrivedAt)}</dd></div>}
            {b.customerNote && <div className="py-2"><dt className="text-muted">یادداشت مشتری</dt><dd className="mt-1 whitespace-pre-line">{b.customerNote}</dd></div>}
          </dl>
        </Card>

        <Card className="space-y-4" data-testid="booking-actions">
          <h2 className="font-bold">اقدام‌ها</h2>
          {actions.length === 0 && !canReschedule && <p className="text-sm text-muted">اقدامی برای شما در این مرحله وجود ندارد.</p>}
          {b.status === "RESCHEDULE_REQUESTED" && party !== "CUSTOMER" ? (
            <div className="flex flex-wrap gap-4">
              <TransitionButton id={b.id} to="AWAITING_APPOINTMENT" approve="1" label="تأیید زمان جدید" reason="none" variant="primary" />
              <TransitionButton id={b.id} to="AWAITING_APPOINTMENT" approve="0" label="رد درخواست (همان زمان قبلی)" reason="none" />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-4">
            {actions
              .filter((t) => !(t.from === "RESCHEDULE_REQUESTED" && t.to === "AWAITING_APPOINTMENT"))
              .map((t) => (
                <TransitionButton
                  key={t.to}
                  id={b.id}
                  to={t.to}
                  label={t.label}
                  reason={reasonFor(t.to)}
                  variant={DANGER.has(t.to) ? "danger" : "primary"}
                  confirmText={DANGER.has(t.to) ? `${t.label}؟` : undefined}
                />
              ))}
          </div>
          {canReschedule && (
            <Link href={`/account/bookings/${b.id}/reschedule`} className="inline-block text-sm text-accent-text underline underline-offset-4">
              درخواست تغییر زمان
            </Link>
          )}
          {party === "CUSTOMER" && ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED"].includes(b.status) && (
            <p className="text-xs text-muted">لغو یا تغییر زمان تا مهلت تعیین‌شده قبل از نوبت ممکن است؛ بعد از آن با مجموعه تماس بگیرید. هزینه‌ای به‌طور خودکار کسر نمی‌شود.</p>
          )}
          {party === "CUSTOMER" && (
            <Link href={`/account/tickets/new?related=booking:${b.id}`} className="inline-block text-sm text-accent-text underline underline-offset-4" data-testid="ticket-about-booking">
              ثبت تیکت درباره این نوبت
            </Link>
          )}
          {party === "CUSTOMER" && b.paymentStatus === "UNPAID" && !["REJECTED", "CANCELLED", "NO_SHOW"].includes(b.status) && (
            <PayButton purpose="BOOKING" id={b.id} enabled={onlinePayment} />
          )}
          {party === "ADMIN" && b.paymentStatus === "UNPAID" && <ManualPaymentForm id={b.id} />}
          {party === "ADMIN" && <BookingFinancePanel bookingId={b.id} status={b.status} paymentStatus={b.paymentStatus} />}
        </Card>
      </div>

      <Card className="mt-6 space-y-4" data-testid="booking-photos">
        <h2 className="font-bold">عکس‌ها</h2>
        {(["BEFORE", "AFTER"] as const).map((kind) => {
          const list = b.photos.filter((p) => p.kind === kind);
          return (
            <div key={kind} className="space-y-2">
              <h3 className="text-sm font-medium">{kind === "BEFORE" ? "قبل" : "بعد"}</h3>
              {list.length === 0 ? (
                <p className="text-xs text-muted">عکسی ثبت نشده است.</p>
              ) : (
                <ul className="flex flex-wrap gap-3">
                  {list.map((p) => (
                    <li key={p.id}>
                      <a href={`/bookings/photos/${p.id}`} target="_blank" rel="noopener">
                        {/* eslint-disable-next-line @next/next/no-img-element -- private, authorized route */}
                        <img src={`/bookings/photos/${p.id}?size=thumb`} alt={p.upload.alt} width={120} height={120} className="h-28 w-28 rounded-lg border border-border object-cover" data-testid={`photo-${kind}`} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {canBefore && <BookingPhotoForm id={b.id} kind="BEFORE" />}
        {canAfter && <BookingPhotoForm id={b.id} kind="AFTER" />}
      </Card>

      {party === "CUSTOMER" && <ConsentPanel bookingId={b.id} />}

      <Card className="mt-6 space-y-3">
        <h2 className="font-bold">تاریخچه وضعیت</h2>
        <ol className="space-y-2 border-s border-border ps-4 text-sm" data-testid="booking-timeline">
          {b.history.map((h) => (
            <li key={h.id}>
              <span className="font-medium">{STATUS_LABELS[h.toStatus]}</span>
              <span className="text-muted"> · {h.actor?.name ?? "سیستم"} · {formatJalaliDateTime(h.createdAt)}</span>
              {h.reason && <p className="text-xs text-muted">{h.reason}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

export type { Party };
