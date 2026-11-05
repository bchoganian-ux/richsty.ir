"use client";

import { useActionState, useEffect, useRef } from "react";
import { approveApplicationAction, publishApplicationProfileAction, setApplicationStatusAction, submitApplicationAction } from "@/lib/applications/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { OneTimeSecret } from "@/components/account/one-time-secret";

/** Public «همکاری با ما» form. */
export function ApplicationForm({ services }: { services: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitApplicationAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={action} className="space-y-4" data-testid="application-form">
      <FormAlerts state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ap-name" name="name" label="نام و نام خانوادگی" required maxLength={100} autoComplete="name" error={err.name} />
        <Field id="ap-phone" name="phone" label="شماره موبایل" required inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09xxxxxxxxx" error={err.phone} />
        <Field id="ap-years" name="yearsExperience" label="سال‌های سابقه کار" required inputMode="numeric" dir="ltr" maxLength={2} error={err.yearsExperience} />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">تخصص‌ها (خدماتی که ارائه می‌دهید)</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2" data-testid="application-services">
          {services.map((s) => (
            <Checkbox key={s.id} id={`ap-svc-${s.id}`} name="serviceIds" value={s.id} label={s.name} />
          ))}
        </div>
        {err.serviceIds && <p className="text-sm text-danger">{err.serviceIds}</p>}
      </fieldset>
      <TextArea id="ap-desc" name="description" label="درباره مدارک و سوابق شما" required rows={5} maxLength={2000} error={err.description} />
      <div className="space-y-1.5">
        <label htmlFor="ap-photos" className="block text-sm font-medium">
          عکس نمونه‌کار (اختیاری، حداکثر ۳ عکس، مجموعاً تا ۵ مگابایت)
        </label>
        <input id="ap-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="block w-full text-sm" aria-describedby="ap-photos-help" />
        <p id="ap-photos-help" className="text-xs text-muted">
          عکس‌ها خصوصی می‌مانند و فقط مدیر سالن و آرایشگر ارشد آن‌ها را می‌بینند.
        </p>
        {err.photos && <p className="text-sm text-danger">{err.photos}</p>}
      </div>
      {/* Honeypot: hidden from people and screen readers; bots tend to fill it. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="ap-website">وب‌سایت</label>
        <input id="ap-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <p className="text-xs text-muted">اطلاعات شما فقط برای بررسی همین درخواست و تماس با شما استفاده می‌شود.</p>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "در حال ارسال…" : "ارسال درخواست همکاری"}
      </Button>
    </ActionForm>
  );
}

function StatusForm({ id, to, label, withNote, variant }: { id: string; to: "REVIEWING" | "REJECTED"; label: string; withNote?: boolean; variant: "secondary" | "danger" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setApplicationStatusAction, undefined);
  return (
    <ActionForm action={action} className="space-y-2" data-testid={`application-${to.toLowerCase()}`}>
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      {withNote && <TextArea id={`ap-note-${to}`} name="note" label="یادداشت داخلی (اختیاری؛ درخواست‌دهنده نمی‌بیند)" rows={2} maxLength={1000} />}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {label}
      </Button>
    </ActionForm>
  );
}

// The approval state lives in ApplicationReview: after approving, the page refreshes (status → APPROVED) and this
// form is replaced, but the one-time password must stay on screen.
function ApproveForm({ id, state, action, pending }: { id: string; state: FormState; action: (fd: FormData) => void; pending: boolean }) {
  return (
    <ActionForm
      action={(fd) => {
        if (confirm("درخواست تأیید و حساب آرایشگر با همین شماره ساخته شود؟")) action(fd);
      }}
      className="space-y-2"
      data-testid="application-approve"
    >
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <TextArea id="ap-note-approve" name="note" label="یادداشت داخلی (اختیاری)" rows={2} maxLength={1000} />
      <p className="text-xs text-muted">با تأیید، حساب آرایشگر با نام و شماره همین درخواست ساخته می‌شود، تخصص‌ها به‌عنوان خدمات او ثبت می‌شوند و پروفایل تیم (منتشرنشده) ساخته می‌شود.</p>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "در حال تأیید…" : "تأیید و ساخت حساب آرایشگر"}
      </Button>
    </ActionForm>
  );
}

function PublishForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(publishApplicationProfileAction, undefined);
  return (
    <ActionForm action={action} className="space-y-2" data-testid="application-publish">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending || !!state?.success}>
        انتشار پروفایل در صفحه تیم
      </Button>
    </ActionForm>
  );
}

/** Decision controls for admins and senior stylists. */
export function ApplicationReview({ id, status, published }: { id: string; status: "NEW" | "REVIEWING" | "APPROVED" | "REJECTED"; published: boolean | null }) {
  const [approved, approve, approving] = useActionState<FormState, FormData>(approveApplicationAction, undefined);
  return (
    <div className="space-y-5">
      {approved?.secret && (
        <div className="space-y-3">
          <FormAlerts state={approved} />
          <OneTimeSecret label="رمز موقت آرایشگر جدید (در اولین ورود باید عوض شود)" values={[approved.secret]} testId="temp-password" />
        </div>
      )}
      {status === "APPROVED" ? (
        published === false && <PublishForm id={id} />
      ) : (
        <>
          <ApproveForm id={id} state={approved?.secret ? undefined : approved} action={approve} pending={approving} />
          <div className="flex flex-wrap items-start gap-6 border-t border-border pt-4">
            {status !== "REVIEWING" && <StatusForm id={id} to="REVIEWING" label="علامت «در حال بررسی»" variant="secondary" />}
            {status !== "REJECTED" && <StatusForm id={id} to="REJECTED" label="رد درخواست" withNote variant="danger" />}
          </div>
        </>
      )}
    </div>
  );
}
