"use client";

import { useActionState } from "react";
import { loginAction, type FormState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}
      {next && <input type="hidden" name="next" value={next} />}
      <Field id="phone" name="phone" label="شماره موبایل" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09xxxxxxxxx" required defaultValue={state?.values?.phone} error={state?.fieldErrors?.phone} />
      <Field id="password" name="password" type="password" label="رمز عبور" autoComplete="current-password" dir="ltr" required error={state?.fieldErrors?.password} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "در حال ورود…" : "ورود"}
      </Button>
    </form>
  );
}
