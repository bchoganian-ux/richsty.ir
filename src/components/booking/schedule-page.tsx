import { getSchedule } from "@/lib/booking/service";
import { removeRecurringBlockAction, removeTimeOffAction } from "@/lib/booking/actions";
import { describeRule } from "@/lib/booking/recurrence";
import { formatJalaliDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete";
import { WeeklyScheduleForm } from "./schedule-editor";
import { RecurringBlockForm, TimeOffForm } from "./unavailability-forms";

const jalaliDay = (date: string) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** Weekly hours + unavailability (one-off and recurring) for one stylist (used by the stylist and by the admin). */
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
      <Card className="space-y-4" data-testid="unavailability">
        <div>
          <h2 className="font-bold">زمان‌های عدم حضور</h2>
          <p className="text-sm text-muted">در این زمان‌ها نوبتی به مشتری نشان داده نمی‌شود. یادداشت‌ها فقط برای شما و مدیر سالن است.</p>
        </div>
        {s.timeOff.length === 0 && s.recurring.length === 0 ? (
          <p className="text-sm text-muted">زمان عدم حضوری ثبت نشده است.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {s.timeOff.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-2" data-testid="timeoff-row">
                <span>
                  <span className="text-muted">یک‌باره: </span>
                  {formatJalaliDateTime(t.startsAt)} تا {formatJalaliDateTime(t.endsAt)}
                  {t.reason && <span className="text-muted"> · {t.reason}</span>}
                </span>
                <ConfirmDeleteButton id={t.id} label="این زمان عدم حضور" action={removeTimeOffAction} />
              </li>
            ))}
            {s.recurring.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-2" data-testid="recurring-row">
                <span>
                  <span className="text-muted">تکراری: </span>
                  {describeRule(r)}
                  {(r.startDate || r.endDate) && (
                    <span className="text-muted">
                      {" "}
                      ({r.startDate ? `از ${jalaliDay(r.startDate)}` : ""}
                      {r.startDate && r.endDate ? " " : ""}
                      {r.endDate ? `تا ${jalaliDay(r.endDate)}` : ""})
                    </span>
                  )}
                  {r.note && <span className="text-muted"> · {r.note}</span>}
                </span>
                <ConfirmDeleteButton id={r.id} label="این زمان تکراری" action={removeRecurringBlockAction} />
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-6 border-t border-border pt-4 lg:grid-cols-2">
          <TimeOffForm stylistId={stylistId} />
          <RecurringBlockForm stylistId={stylistId} />
        </div>
      </Card>
    </div>
  );
}
