"use client";

import { useActionState, useEffect, useRef } from "react";
import { submitContactAction } from "@/lib/cms/content-actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

export function ContactForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(submitContactAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);

  return (
    <ActionForm ref={ref} action={action} className="space-y-4" data-testid="contact-form">
      <FormAlerts state={state} />
      <Field id="contact-name" name="name" label="نام" required maxLength={100} autoComplete="name" error={err.name} />
      <Field id="contact-phone" name="phone" label="شماره موبایل" required inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09xxxxxxxxx" error={err.phone} />
      <TextArea id="contact-message" name="message" label="پیام" required rows={5} maxLength={2000} error={err.message} />
      {/* Honeypot: hidden from people and screen readers; bots tend to fill it. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="contact-website">وب‌سایت</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <p className="text-xs text-muted">اطلاعات شما فقط برای پاسخ به همین پیام استفاده می‌شود.</p>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "در حال ارسال…" : "ارسال پیام"}
      </Button>
    </ActionForm>
  );
}
