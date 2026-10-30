"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePasswordAction } from "@/lib/users/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

export function ChangePasswordForm({ currentLabel = "رمز عبور فعلی" }: { currentLabel?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePasswordAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={action} className="space-y-4" data-testid="change-password-form">
      <FormAlerts state={state} />
      <Field id="pw-current" name="current" type="password" label={currentLabel} required dir="ltr" autoComplete="current-password" error={err.current} />
      <Field id="pw-next" name="next" type="password" label="رمز عبور جدید (حداقل ۱۰ کاراکتر)" required dir="ltr" autoComplete="new-password" error={err.next} />
      <Field id="pw-confirm" name="confirm" type="password" label="تکرار رمز عبور جدید" required dir="ltr" autoComplete="new-password" error={err.confirm} />
      <p className="text-xs text-muted">بعد از تغییر رمز، از همه دستگاه‌های دیگر خارج می‌شوید.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "تغییر رمز عبور"}
      </Button>
    </ActionForm>
  );
}
