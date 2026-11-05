"use client";

import { useActionState, useEffect, useState } from "react";
import { addRecurringBlockAction, addTimeOffAction } from "@/lib/booking/actions";
import type { FormState } from "@/lib/form";
import { WEEKDAYS } from "@/lib/cms/schema";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

const control = "h-11 w-full rounded-xl border border-border bg-surface px-3 text-text";

function jalali(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** Gregorian date input (browser picker) with the Jalali date shown under it. */
// Uncontrolled on purpose: a value typed before hydration (slow devices) must survive re-renders after a submit.
function DateField({ id, name, label, required }: { id: string; name: string; label: string; required?: boolean }) {
  const [v, setV] = useState("");
  // Pick up a value entered before hydration, so the Jalali hint matches what will be sent.
  useEffect(() => {
    const el = document.getElementById(id);
    if (el instanceof HTMLInputElement && el.value) setV(el.value);
  }, [id]);
  return (
    <div>
      <Field id={id} name={name} type="date" label={label} required={required} dir="ltr" onChange={(e) => setV(e.target.value)} />
      <p className="mt-1 min-h-5 text-xs text-muted" aria-live="polite" data-testid={`${id}-jalali`}>
        {jalali(v)}
      </p>
    </div>
  );
}

/** Active bookings inside the new block: listed, nothing is cancelled; saving needs an explicit tick. */
function ConflictBox({ conflicts }: { conflicts?: string[] }) {
  if (!conflicts?.length) return null;
  return (
    <div className="space-y-2 rounded-xl border border-danger bg-danger-bg p-3 text-sm" role="alert" data-testid="conflict-box">
      <p className="font-medium">نوبت‌های فعال در این بازه:</p>
      <ul className="list-inside list-disc space-y-1" data-testid="conflict-list">
        {conflicts.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="confirmConflicts" className="mt-1 h-4 w-4" data-testid="confirm-conflicts" />
        <span>با وجود این نوبت‌ها ثبت شود (نوبت‌ها لغو نمی‌شوند و مدیر سالن برای پیگیری مطلع می‌شود).</span>
      </label>
    </div>
  );
}

export function TimeOffForm({ stylistId }: { stylistId: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(addTimeOffAction, undefined);
  return (
    <ActionForm action={run} className="space-y-3" data-testid="timeoff-form">
      <h3 className="font-medium">یک‌باره (مرخصی، چند ساعت یا چند روز)</h3>
      <FormAlerts state={state} />
      <ConflictBox conflicts={state?.conflicts} />
      <input type="hidden" name="stylistId" value={stylistId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField id="to-fromDate" name="fromDate" label="از تاریخ" required />
        <Field id="to-fromTime" name="fromTime" type="time" label="از ساعت (خالی = اول روز)" dir="ltr" />
        <DateField id="to-toDate" name="toDate" label="تا تاریخ" required />
        <Field id="to-toTime" name="toTime" type="time" label="تا ساعت (خالی = آخر روز)" dir="ltr" />
      </div>
      <Field id="to-reason" name="reason" label="یادداشت (اختیاری، فقط برای شما و مدیر)" maxLength={200} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ثبت زمان یک‌باره
      </Button>
    </ActionForm>
  );
}

const KINDS = [
  { value: "DAILY", label: "هر روز" },
  { value: "WEEKLY", label: "هر هفته" },
  { value: "MONTHLY_DAY", label: "هر ماه، روز مشخص" },
  { value: "MONTHLY_WEEKDAY", label: "هر ماه، مثل «اولین شنبه»" },
] as const;

export function RecurringBlockForm({ stylistId }: { stylistId: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(addRecurringBlockAction, undefined);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("WEEKLY");
  const [allDay, setAllDay] = useState(false);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-3" data-testid="recurring-form">
      <h3 className="font-medium">تکراری</h3>
      <FormAlerts state={state} />
      <ConflictBox conflicts={state?.conflicts} />
      <input type="hidden" name="stylistId" value={stylistId} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">تکرار</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label key={k.value} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-surface-2">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "WEEKLY" && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">روزهای هفته</legend>
          <div className="flex flex-wrap gap-2" data-testid="weekday-picker">
            {WEEKDAYS.map((w, i) => (
              <label key={w} className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-surface-2">
                <input type="checkbox" name="weekdays" value={i} />
                {w}
              </label>
            ))}
          </div>
          {err.weekdays && <p className="mt-1 text-sm text-danger">{err.weekdays}</p>}
        </fieldset>
      )}
      {kind === "MONTHLY_DAY" && (
        <div className="space-y-1.5">
          <label htmlFor="rb-monthDay" className="block text-sm font-medium">
            روز ماه (تقویم شمسی)
          </label>
          <select id="rb-monthDay" name="monthDay" className={control} defaultValue="1">
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {(i + 1).toLocaleString("fa-IR")}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted">ماهی که این روز را ندارد (مثلاً ۳۱ در مهر) رد می‌شود.</p>
        </div>
      )}
      {kind === "MONTHLY_WEEKDAY" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="rb-monthWeek" className="block text-sm font-medium">
              کدام
            </label>
            <select id="rb-monthWeek" name="monthWeek" className={control} defaultValue="1">
              <option value="1">اولین</option>
              <option value="2">دومین</option>
              <option value="3">سومین</option>
              <option value="4">چهارمین</option>
              <option value="-1">آخرین</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="rb-monthWeekday" className="block text-sm font-medium">
              روز هفته
            </label>
            <select id="rb-monthWeekday" name="monthWeekday" className={control} defaultValue="0">
              {WEEKDAYS.map((w, i) => (
                <option key={w} value={i}>
                  {w}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        تمام روز
      </label>
      {!allDay && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="rb-fromTime" name="fromTime" type="time" label="از ساعت" dir="ltr" error={err.time} />
          <Field id="rb-toTime" name="toTime" type="time" label="تا ساعت" dir="ltr" />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField id="rb-startDate" name="startDate" label="شروع تکرار (اختیاری)" />
        <DateField id="rb-endDate" name="endDate" label="پایان تکرار (اختیاری)" />
      </div>
      <Field id="rb-note" name="note" label="یادداشت (اختیاری، فقط برای شما و مدیر)" maxLength={200} error={err.note} />
      <p className="text-xs text-muted">ساعت‌ها به وقت تهران. نوبت‌هایی که قبلاً گرفته شده‌اند خودکار لغو نمی‌شوند.</p>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ثبت زمان تکراری
      </Button>
    </ActionForm>
  );
}
