"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/lib/users/actions";
import type { FormState } from "@/lib/form";
import { toPersianDigits } from "@/lib/format";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

export function ProfileForm({ user }: { user: { name: string; phone: string; email: string | null } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfileAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={action} className="space-y-4" data-testid="profile-form">
      <FormAlerts state={state} />
      <Field id="profile-name" name="name" label="نام و نام خانوادگی" required maxLength={100} autoComplete="name" defaultValue={user.name} error={err.name} />
      <Field id="profile-email" name="email" label="ایمیل (اختیاری)" type="email" dir="ltr" maxLength={191} autoComplete="email" defaultValue={user.email ?? ""} error={err.email} />
      <div className="space-y-1.5">
        <p className="text-sm font-medium">شماره موبایل</p>
        <p dir="ltr" className="rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-end text-muted" data-testid="profile-phone">
          {toPersianDigits(user.phone)}
        </p>
        <p className="text-xs text-muted">تغییر شماره موبایل بعد از راه‌اندازی تأیید پیامکی امکان‌پذیر می‌شود. فعلاً از مدیر بخواهید.</p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیره پروفایل"}
      </Button>
    </ActionForm>
  );
}
