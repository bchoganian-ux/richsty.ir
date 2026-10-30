"use client";

import { useActionState } from "react";
import { addTimeOffAction, saveScheduleAction } from "@/lib/booking/actions";
import type { FormState } from "@/lib/form";
import { WEEKDAYS } from "@/lib/cms/schema";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type Range = { startMin: number; endMin: number };
type Day = { working: Range[]; breaks: Range[] };
const hhmm = (m?: number) => (m === undefined ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const timeInput = "h-9 w-24 rounded-lg border border-border bg-surface px-2 text-sm";

function RangeInputs({ prefix, day, ranges, label }: { prefix: "w" | "b"; day: number; ranges: Range[]; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-14 text-muted">{label}</span>
      {[0, 1].map((i) => (
        <span key={i} className="flex items-center gap-1">
          <input type="time" name={`${prefix}${day}_${i}_start`} defaultValue={hhmm(ranges[i]?.startMin)} aria-label={`${WEEKDAYS[day]} ${label} ${i + 1} شروع`} className={timeInput} dir="ltr" />
          <span className="text-muted">تا</span>
          <input type="time" name={`${prefix}${day}_${i}_end`} defaultValue={hhmm(ranges[i]?.endMin === 1440 ? 1439 : ranges[i]?.endMin)} aria-label={`${WEEKDAYS[day]} ${label} ${i + 1} پایان`} className={timeInput} dir="ltr" />
        </span>
      ))}
    </div>
  );
}

/** Weekly hours (up to 2 ranges per day) + breaks (up to 2). Empty = day off. */
export function WeeklyScheduleForm({ stylistId, week }: { stylistId: string; week: Day[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(saveScheduleAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="schedule-form">
      <FormAlerts state={state} />
      <input type="hidden" name="stylistId" value={stylistId} />
      <div className="divide-y divide-border rounded-xl border border-border">
        {WEEKDAYS.map((label, d) => (
          <div key={d} className="space-y-2 p-3" data-testid={`schedule-day-${d}`}>
            <p className="font-medium">{label}</p>
            <RangeInputs prefix="w" day={d} ranges={week[d]?.working ?? []} label="کاری" />
            <RangeInputs prefix="b" day={d} ranges={week[d]?.breaks ?? []} label="استراحت" />
            {err[`day${d}`] && <p className="text-sm text-danger">{err[`day${d}`]}</p>}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">روزی که ساعت کاری ندارد تعطیل است. ساعت‌ها به وقت تهران.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیره برنامه هفتگی"}
      </Button>
    </ActionForm>
  );
}

export function TimeOffForm({ stylistId }: { stylistId: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(addTimeOffAction, undefined);
  return (
    <ActionForm action={run} className="space-y-3" data-testid="timeoff-form">
      <FormAlerts state={state} />
      <input type="hidden" name="stylistId" value={stylistId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="to-fromDate" name="fromDate" type="date" label="از تاریخ (میلادی)" required dir="ltr" />
        <Field id="to-fromTime" name="fromTime" type="time" label="از ساعت (خالی = اول روز)" dir="ltr" />
        <Field id="to-toDate" name="toDate" type="date" label="تا تاریخ (میلادی)" required dir="ltr" />
        <Field id="to-toTime" name="toTime" type="time" label="تا ساعت (خالی = آخر روز)" dir="ltr" />
      </div>
      <Field id="to-reason" name="reason" label="دلیل (اختیاری، فقط برای مدیر و آرایشگر)" maxLength={200} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ثبت مرخصی
      </Button>
    </ActionForm>
  );
}
