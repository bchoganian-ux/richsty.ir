"use client";

import { useActionState } from "react";
import { confirmTwoFactorAction, disableTwoFactorAction } from "@/lib/users/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { OneTimeSecret } from "@/components/account/one-time-secret";

export function ConfirmTwoFactorForm({ qrDataUrl, secret }: { qrDataUrl: string; secret: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(confirmTwoFactorAction, undefined);
  if (state?.secrets)
    return (
      <div className="space-y-4">
        <FormAlerts state={state} />
        <OneTimeSecret label="کدهای بازیابی (هر کد فقط یک بار کار می‌کند)" values={state.secrets} testId="recovery-codes" />
        {/* Full page load (not <Link>) so the admin layout re-renders and drops the "enable 2FA" banner. */}
        <a href="/admin/security" className="text-sm text-accent-text underline underline-offset-4">
          ذخیره کردم، ادامه
        </a>
      </div>
    );
  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1 ps-5 text-sm text-muted">
        <li>برنامه احراز هویت را روی گوشی باز کنید.</li>
        <li>کد QR را اسکن کنید یا کلید را دستی وارد کنید.</li>
        <li>کد ۶ رقمی نمایش‌داده‌شده را وارد کنید.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated data: URL */}
        <img src={qrDataUrl} alt="کد QR برای افزودن حساب به برنامه احراز هویت" width={220} height={220} className="rounded-lg border border-border bg-surface" />
        <div className="min-w-0 space-y-1 text-sm">
          <p className="text-muted">کلید دستی:</p>
          <p dir="ltr" className="break-all font-mono tracking-wider" data-testid="totp-secret">
            {secret}
          </p>
        </div>
      </div>
      <ActionForm action={action} className="space-y-3" data-testid="twofa-confirm-form">
        <FormAlerts state={state} />
        <Field id="totp-code" name="code" label="کد ۶ رقمی" required inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={10} />
        <Button type="submit" disabled={pending}>
          {pending ? "در حال بررسی…" : "تأیید و فعال‌سازی"}
        </Button>
      </ActionForm>
    </div>
  );
}

export function DisableTwoFactorForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(disableTwoFactorAction, undefined);
  return (
    <details className="rounded-xl border border-border p-3">
      <summary className="cursor-pointer text-sm text-danger">غیرفعال کردن ورود دومرحله‌ای</summary>
      <ActionForm action={action} className="mt-3 space-y-3" data-testid="twofa-disable-form">
        <FormAlerts state={state} />
        <Field id="disable-password" name="password" type="password" label="رمز عبور فعلی" required dir="ltr" autoComplete="current-password" />
        <Field id="disable-code" name="code" label="کد ۶ رقمی یا کد بازیابی" required dir="ltr" autoComplete="one-time-code" maxLength={40} />
        <Button type="submit" variant="danger" size="sm" disabled={pending}>
          {pending ? "در حال بررسی…" : "غیرفعال کن"}
        </Button>
      </ActionForm>
    </details>
  );
}
