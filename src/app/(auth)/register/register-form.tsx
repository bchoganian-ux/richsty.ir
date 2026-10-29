"use client";

import { useActionState } from "react";
import { registerAction, type FormState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";

export function RegisterForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}
      <Field id="name" name="name" label="نام و نام خانوادگی" autoComplete="name" required defaultValue={state?.values?.name} error={state?.fieldErrors?.name} />
      <Field id="phone" name="phone" label="شماره موبایل" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09xxxxxxxxx" required defaultValue={state?.values?.phone} error={state?.fieldErrors?.phone} />
      <Field id="password" name="password" type="password" label="رمز عبور (حداقل ۱۰ کاراکتر)" autoComplete="new-password" dir="ltr" required error={state?.fieldErrors?.password} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "در حال ثبت‌نام…" : "ثبت‌نام"}
      </Button>
    </form>
  );
}
