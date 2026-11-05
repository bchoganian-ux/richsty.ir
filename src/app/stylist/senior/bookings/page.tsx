import type { Metadata } from "next";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { adminBookingQuerySchema, listBookingsForAdmin, listStylistsForAdmin } from "@/lib/booking/queries";
import { getBookingSettings } from "@/lib/booking/service";
import { BOOKING_STATUSES, STATUS_LABELS } from "@/lib/booking/state-machine";
import { toPersianDigits } from "@/lib/format";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { BookingList } from "@/components/booking/booking-list";
import { ReadOnlyNote, SeniorTabs } from "@/components/senior/senior-ui";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "رزرو همه آرایشگرها", robots: { index: false } };

const input = "h-10 w-full rounded-xl border border-border bg-surface px-2 text-sm";

export default async function SeniorBookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeniorStylistPage("/stylist/senior/bookings");
  const raw = await searchParams;
  const q = adminBookingQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const [{ rows, total, pages }, stylists, s] = await Promise.all([listBookingsForAdmin(q), listStylistsForAdmin(), getBookingSettings()]);
  return (
    <>
      <AdminPageHeader title="رزرو همه آرایشگرها" description={`${toPersianDigits(String(total))} رزرو. تاریخ‌ها به وقت تهران.`} />
      <SeniorTabs active="bookings" />
      <ReadOnlyNote />
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" role="search" data-testid="booking-filters">
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={q.status ?? ""} className={input}>
            <option value="">همه</option>
            {BOOKING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">آرایشگر</span>
          <select name="stylist" defaultValue={q.stylist ?? ""} className={input}>
            <option value="">همه</option>
            {stylists.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">از تاریخ (میلادی)</span>
          <input type="date" name="from" defaultValue={q.from} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">تا تاریخ (میلادی)</span>
          <input type="date" name="to" defaultValue={q.to} className={input} />
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      <BookingList rows={rows} base="/stylist/senior/bookings" show="both" unit={s.priceDisplayUnit} empty="رزروی پیدا نشد." />
      <Pagination page={q.page} pages={pages} base="/stylist/senior/bookings" params={{ status: q.status, stylist: q.stylist, from: q.from, to: q.to }} />
    </>
  );
}
