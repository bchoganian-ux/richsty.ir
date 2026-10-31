"use client";

import { useActionState } from "react";
import { setConsentAction, withdrawConsentAction } from "@/lib/portfolio/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

const SCOPES = [
  { value: "INTERNAL_ONLY", label: "فقط برای سوابق داخلی مجموعه" },
  { value: "CUSTOMER_VISIBLE", label: "فقط برای خودم (در حساب کاربری‌ام)" },
  { value: "PUBLIC_PORTFOLIO", label: "انتشار در نمونه‌کارهای عمومی سایت (پس از تأیید مدیر)" },
];

/** Customer's publication consent for one booking. Nothing is pre-selected: publishing is an explicit opt-in. */
export function ConsentForm({ bookingId, current, allowFace, text }: { bookingId: string; current: string | null; allowFace: boolean; text: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(setConsentAction, undefined);
  const [wState, withdraw, wPending] = useActionState<FormState, FormData>(withdrawConsentAction, undefined);
  return (
    <div className="space-y-4" data-testid="consent-panel">
      <FormAlerts state={state ?? wState} />
      <p className="whitespace-pre-line rounded-xl bg-surface-2 p-3 text-xs leading-6 text-muted" data-testid="consent-text">
        {text}
      </p>
      <ActionForm action={run} className="space-y-3" data-testid="consent-form">
        <input type="hidden" name="bookingId" value={bookingId} />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">استفاده از عکس‌های قبل و بعد این نوبت</legend>
          {SCOPES.map((s) => (
            <label key={s.value} className="flex items-center gap-2 text-sm">
              <input type="radio" name="scope" value={s.value} defaultChecked={current === s.value} />
              {s.label}
            </label>
          ))}
        </fieldset>
        <Checkbox id="consent-face" name="allowFaceVisible" label="صورت من در عکس‌ها قابل مشاهده باشد (اختیاری)" defaultChecked={allowFace} />
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          ثبت انتخاب
        </Button>
      </ActionForm>
      {current && (
        <ActionForm
          action={(fd) => {
            if (confirm("اجازه استفاده از عکس‌ها لغو شود؟ اگر منتشر شده باشند، فوراً از سایت حذف می‌شوند.")) withdraw(fd);
          }}
          data-testid="consent-withdraw"
        >
          <input type="hidden" name="bookingId" value={bookingId} />
          <Button type="submit" size="sm" variant="danger" disabled={wPending}>
            لغو اجازه
          </Button>
        </ActionForm>
      )}
    </div>
  );
}
