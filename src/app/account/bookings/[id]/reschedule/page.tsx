import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { bookableDates, getBookingForViewer, getSlots } from "@/lib/booking/service";
import { availableTransitions } from "@/lib/booking/state-machine";
import { formatTehranTime, isDateString } from "@/lib/booking/time";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { DateLinks } from "@/components/booking/date-picker";
import { RescheduleForm } from "@/components/booking/slot-form";
import { whenLabel } from "@/components/booking/booking-list";

export const metadata: Metadata = { title: "تغییر زمان نوبت", robots: { index: false } };

export default async function ReschedulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> }) {
  const [{ id }, { date }] = await Promise.all([params, searchParams]);
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], `/account/bookings/${encodeURIComponent(id)}/reschedule`);
  if (forbidden) return <Forbidden />;
  const data = await getBookingForViewer(id, { id: user.id, role: user.role });
  if (!data) notFound();
  const b = data.booking;
  const allowed = availableTransitions(b.status, "CUSTOMER").some((t) => t.to === "RESCHEDULE_REQUESTED");
  const dates = allowed ? await bookableDates() : [];
  const day = date && isDateString(date) && dates.includes(date) ? date : undefined;
  const item = { kind: "service" as const, id: "", slug: "", name: b.itemName, durationMin: b.durationMin, priceRials: b.priceRials, serviceIds: [] };
  const slots = day ? await getSlots(b.stylistId, item, day, { excludeBookingId: b.id }) : [];
  return (
    <>
      <AdminPageHeader title="درخواست تغییر زمان" description={`${b.itemName} · زمان فعلی: ${whenLabel(b.startsAt)}`}>
        <Link href={`/account/bookings/${b.id}`} className="text-sm text-accent-text underline underline-offset-4">
          بازگشت
        </Link>
      </AdminPageHeader>
      {!allowed ? (
        <Card className="text-muted">در این مرحله تغییر زمان از سایت ممکن نیست. برای تغییر با مجموعه تماس بگیرید.</Card>
      ) : (
        <div className="space-y-6">
          <DateLinks dates={dates} selected={day} href={(d) => `/account/bookings/${b.id}/reschedule?date=${d}`} />
          {day &&
            (slots.length === 0 ? (
              <Card className="text-muted" data-testid="no-slots">در این روز زمان خالی وجود ندارد.</Card>
            ) : (
              <Card>
                <RescheduleForm id={b.id} slots={slots.map((s) => ({ iso: s.toISOString(), label: formatTehranTime(s) }))} />
                <p className="mt-3 text-xs text-muted">زمان جدید پس از تأیید آرایشگر یا مدیر اعمال می‌شود؛ تا آن موقع نوبت فعلی شما سر جایش می‌ماند.</p>
              </Card>
            ))}
        </div>
      )}
    </>
  );
}
