"use client";

import { useActionState } from "react";
import { verifyTwoFactorAction, type FormState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";

export function TwoFactorForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(verifyTwoFactorAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}
      <Field id="code" name="code" label="کد تأیید" required inputMode="text" autoComplete="one-time-code" dir="ltr" maxLength={40} autoFocus error={state?.fieldErrors?.code} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "در حال بررسی…" : "تأیید"}
      </Button>
    </form>
  );
}
