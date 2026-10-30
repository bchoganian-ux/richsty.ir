"use client";

import { useActionState } from "react";
import { saveBookingSettingsAction } from "@/lib/booking/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type S = {
  stylistApprovalRequired: boolean;
  customerConfirmRequired: boolean;
  autoCompleteAfterHours: number | null;
  slotStepMin: number;
  horizonDays: number;
  minLeadMinutes: number;
  customerChangeCutoffHours: number;
  priceDisplayUnit: "RIAL" | "TOMAN";
};

export function BookingSettingsForm({ settings: s }: { settings: S }) {
  const [state, run, pending] = useActionState<FormState, FormData>(saveBookingSettingsAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-5" data-testid="booking-settings-form">
      <FormAlerts state={state} />
      <div className="space-y-2">
        <Checkbox id="bs-approval" name="stylistApprovalRequired" label="رزرو جدید نیاز به تأیید آرایشگر دارد" defaultChecked={s.stylistApprovalRequired} />
        <Checkbox id="bs-confirm" name="customerConfirmRequired" label="اتمام کار نیاز به تأیید نهایی مشتری دارد" defaultChecked={s.customerConfirmRequired} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="bs-auto" name="autoCompleteAfterHours" label="تأیید خودکار بعد از چند ساعت بی‌پاسخی (خالی = خاموش)" inputMode="numeric" dir="ltr" defaultValue={s.autoCompleteAfterHours ?? ""} error={err.autoCompleteAfterHours} />
        <Select id="bs-step" name="slotStepMin" label="فاصله زمان‌های پیشنهادی (دقیقه)" defaultValue={String(s.slotStepMin)} error={err.slotStepMin}>
          {[5, 10, 15, 20, 30, 60].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>
        <Field id="bs-horizon" name="horizonDays" label="حداکثر چند روز جلوتر قابل رزرو" inputMode="numeric" dir="ltr" defaultValue={s.horizonDays} error={err.horizonDays} />
        <Field id="bs-lead" name="minLeadMinutes" label="حداقل فاصله از الان تا نوبت (دقیقه)" inputMode="numeric" dir="ltr" defaultValue={s.minLeadMinutes} error={err.minLeadMinutes} />
        <Field id="bs-cutoff" name="customerChangeCutoffHours" label="لغو/تغییر توسط مشتری تا چند ساعت قبل از نوبت" inputMode="numeric" dir="ltr" defaultValue={s.customerChangeCutoffHours} error={err.customerChangeCutoffHours} />
        <Select id="bs-unit" name="priceDisplayUnit" label="نمایش قیمت‌ها" defaultValue={s.priceDisplayUnit} error={err.priceDisplayUnit}>
          <option value="RIAL">ریال</option>
          <option value="TOMAN">تومان</option>
        </Select>
      </div>
      <p className="text-xs text-muted">قیمت‌ها همیشه به ریال ذخیره می‌شوند؛ این گزینه فقط نحوه نمایش را تغییر می‌دهد. تأیید خودکار به یک زمان‌بند (cron) روی سرور نیاز دارد که هنوز راه‌اندازی نشده است.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیره تنظیمات"}
      </Button>
    </ActionForm>
  );
}
