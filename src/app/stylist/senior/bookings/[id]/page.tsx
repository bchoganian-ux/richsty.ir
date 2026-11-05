import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { seniorBookingDetail } from "@/lib/senior/queries";
import { getBookingSettings } from "@/lib/booking/service";
import { PAYMENT_LABELS, STATUS_LABELS, type BookingStatusName } from "@/lib/booking/state-machine";
import { formatJalaliDateTime } from "@/lib/format";
import { formatDuration, formatMoney } from "@/lib/money";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/booking/booking-list";
import { History, ReadOnlyNote, Row, SeniorTabs } from "@/components/senior/senior-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "جزئیات رزرو", robots: { index: false } };

export default async function SeniorBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSeniorStylistPage(`/stylist/senior/bookings/${encodeURIComponent(id)}`);
  const [b, s] = await Promise.all([id.length <= 40 ? seniorBookingDetail(id) : null, getBookingSettings()]);
  if (!b) notFound();
  return (
    <>
      <AdminPageHeader title={b.itemName} description={`آرایشگر: ${b.stylist.name}`} />
      <SeniorTabs active="bookings" />
      <ReadOnlyNote />
      <div className="space-y-4" data-testid="senior-booking">
        <Card>
          <dl className="divide-y divide-border text-sm">
            <Row label="وضعیت"><StatusBadge status={b.status as BookingStatusName} /></Row>
            <Row label="زمان">{formatJalaliDateTime(b.startsAt)}</Row>
            <Row label="مدت">{formatDuration(b.durationMin)}</Row>
            <Row label="آرایشگر">{b.stylist.name}</Row>
            <Row label="مشتری">{b.customer.name}</Row>
            <Row label="مبلغ">{formatMoney(b.priceRials, s.priceDisplayUnit)}</Row>
            <Row label="پرداخت">{PAYMENT_LABELS[b.paymentStatus]}</Row>
            {b.requestedStartsAt && <Row label="زمان درخواستی جدید">{formatJalaliDateTime(b.requestedStartsAt)}</Row>}
            {b.customerNote && <Row label="یادداشت مشتری">{b.customerNote}</Row>}
          </dl>
        </Card>
        <History rows={b.history} label={(x) => STATUS_LABELS[x as BookingStatusName] ?? x} />
        <Link href="/stylist/senior/bookings" className="text-sm text-accent-text underline underline-offset-4">بازگشت به فهرست</Link>
      </div>
    </>
  );
}
