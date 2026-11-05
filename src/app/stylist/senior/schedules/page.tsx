import type { Metadata } from "next";
import Link from "next/link";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { listStylistsForAdmin } from "@/lib/booking/queries";
import { getSchedule } from "@/lib/booking/service";
import { describeRule } from "@/lib/booking/recurrence";
import { minutesToHHMM } from "@/lib/booking/time";
import { WEEKDAYS } from "@/lib/cms/schema";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ReadOnlyNote, SeniorTabs } from "@/components/senior/senior-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "حضور و عدم حضور آرایشگرها", robots: { index: false } };

const range = (r: { startMin: number; endMin: number }) => toPersianDigits(`${minutesToHHMM(r.startMin)}–${minutesToHHMM(r.endMin)}`);

// Read-only. Private notes on unavailable times stay with the stylist and the admin (not shown here).
export default async function SeniorSchedulesPage({ searchParams }: { searchParams: Promise<{ stylist?: string }> }) {
  await requireSeniorStylistPage("/stylist/senior/schedules");
  const stylists = await listStylistsForAdmin();
  const { stylist } = await searchParams;
  const selected = stylists.find((s) => s.id === stylist) ?? stylists[0];
  const s = selected ? await getSchedule(selected.id) : null;
  return (
    <>
      <AdminPageHeader title="حضور و عدم حضور آرایشگرها" description="برنامه کاری هفتگی و زمان‌های عدم حضور هر آرایشگر." />
      <SeniorTabs active="schedules" />
      <ReadOnlyNote />
      <ul className="mb-6 flex flex-wrap gap-2" data-testid="stylist-picker">
        {stylists.map((x) => (
          <li key={x.id}>
            <Link
              href={`/stylist/senior/schedules?stylist=${x.id}`}
              aria-current={x.id === selected?.id ? "true" : undefined}
              className={x.id === selected?.id ? "inline-block rounded-xl border border-accent bg-accent px-3 py-1.5 text-sm text-accent-fg" : "inline-block rounded-xl border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2"}
            >
              {x.name}
            </Link>
          </li>
        ))}
      </ul>
      {selected && s && (
        <div className="space-y-4" data-testid="senior-schedule">
          <Card className="space-y-2">
            <h2 className="font-bold">برنامه هفتگی {selected.name}</h2>
            <ul className="divide-y divide-border text-sm">
              {WEEKDAYS.map((day, d) => {
                const w = s.working.filter((x) => x.weekday === d);
                const b = s.breaks.filter((x) => x.weekday === d);
                return (
                  <li key={day} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-medium">{day}</span>
                    <span>
                      {w.length ? w.map(range).join("، ") : <span className="text-muted">تعطیل</span>}
                      {b.length > 0 && <span className="text-muted"> · استراحت {b.map(range).join("، ")}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card className="space-y-2">
            <h2 className="font-bold">زمان‌های عدم حضور</h2>
            {s.timeOff.length === 0 && s.recurring.length === 0 ? (
              <p className="text-sm text-muted">زمان عدم حضوری ثبت نشده است.</p>
            ) : (
              <ul className="space-y-2 text-sm" data-testid="senior-unavailability">
                {s.timeOff.map((t) => (
                  <li key={t.id} className="rounded-xl border border-border p-2">
                    یک‌باره: {formatJalaliDateTime(t.startsAt)} تا {formatJalaliDateTime(t.endsAt)}
                  </li>
                ))}
                {s.recurring.map((r) => (
                  <li key={r.id} className="rounded-xl border border-border p-2">
                    تکراری: {describeRule(r)}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
