import { getSchedule } from "@/lib/booking/service";
import { removeTimeOffAction } from "@/lib/booking/actions";
import { formatJalaliDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete";
import { TimeOffForm, WeeklyScheduleForm } from "./schedule-editor";

/** Weekly hours + time off for one stylist (used by the stylist and by the admin). */
export async function ScheduleEditor({ stylistId }: { stylistId: string }) {
  const s = await getSchedule(stylistId);
  const week = Array.from({ length: 7 }, (_, d) => ({
    working: s.working.filter((w) => w.weekday === d).map(({ startMin, endMin }) => ({ startMin, endMin })),
    breaks: s.breaks.filter((w) => w.weekday === d).map(({ startMin, endMin }) => ({ startMin, endMin })),
  }));
  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <h2 className="font-bold">برنامه هفتگی</h2>
        <WeeklyScheduleForm stylistId={stylistId} week={week} />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-bold">مرخصی و روزهای تعطیل</h2>
        {s.timeOff.length === 0 ? (
          <p className="text-sm text-muted">مرخصی آینده‌ای ثبت نشده است.</p>
        ) : (
          <ul className="space-y-2 text-sm" data-testid="timeoff-list">
            {s.timeOff.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-2">
                <span>
                  {formatJalaliDateTime(t.startsAt)} تا {formatJalaliDateTime(t.endsAt)}
                  {t.reason && <span className="text-muted"> · {t.reason}</span>}
                </span>
                <ConfirmDeleteButton id={t.id} label="این مرخصی" action={removeTimeOffAction} />
              </li>
            ))}
          </ul>
        )}
        <TimeOffForm stylistId={stylistId} />
      </Card>
    </div>
  );
}
