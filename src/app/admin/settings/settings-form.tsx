"use client";

import { useActionState, useState } from "react";
import { updateSettingsAction } from "@/lib/cms/actions";
import { MAX_SOCIAL_LINKS, WEEKDAYS, type SiteSettings } from "@/lib/cms/schema";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, TextArea } from "@/components/ui/field";

const DEFAULT_DAY = { closed: false, open: "10:00", close: "20:00" };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-bold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateSettingsAction, undefined);
  const [hoursEnabled, setHoursEnabled] = useState(settings.workingHours.length === 7);
  const err = state?.fieldErrors ?? {};

  return (
    <ActionForm action={action} className="space-y-6" data-testid="settings-form">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}

      <Section title="اطلاعات مجموعه">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="businessName" name="businessName" label="نام مجموعه" required maxLength={100} defaultValue={settings.businessName} error={err.businessName} />
          <Field id="tagline" name="tagline" label="شعار کوتاه" required maxLength={200} defaultValue={settings.tagline} error={err.tagline} />
          <Field id="phone" name="phone" label="تلفن تماس" inputMode="tel" dir="ltr" placeholder="021xxxxxxxx" defaultValue={settings.phone ?? ""} error={err.phone} />
          <Field id="email" name="email" label="ایمیل" type="email" dir="ltr" defaultValue={settings.email ?? ""} error={err.email} />
        </div>
        <TextArea id="address" name="address" label="آدرس" maxLength={300} rows={2} defaultValue={settings.address ?? ""} error={err.address} />
      </Section>

      <Section title="ساعات کاری" description="اگر غیرفعال باشد، ساعات کاری در سایت نمایش داده نمی‌شود.">
        <Checkbox id="hoursEnabled" name="hoursEnabled" label="نمایش ساعات کاری" checked={hoursEnabled} onChange={(e) => setHoursEnabled(e.target.checked)} />
        {err.hours && <Alert>{err.hours}</Alert>}
        {hoursEnabled && (
          <div className="divide-y divide-border rounded-xl border border-border">
            {WEEKDAYS.map((label, day) => {
              const d = settings.workingHours[day] ?? DEFAULT_DAY;
              const e = err[`hours.${day}.close`] ?? err[`hours.${day}.open`];
              return (
                <div key={day} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="w-20 font-medium">{label}</span>
                  <Checkbox id={`hours-${day}-closed`} name={`hours.${day}.closed`} label="تعطیل" defaultChecked={d.closed} />
                  <label className="flex items-center gap-2 text-sm">
                    از
                    <input type="time" name={`hours.${day}.open`} aria-label={`${label} شروع`} defaultValue={d.open} dir="ltr" className="h-10 rounded-xl border border-border bg-surface px-2" />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    تا
                    <input type="time" name={`hours.${day}.close`} aria-label={`${label} پایان`} defaultValue={d.close} dir="ltr" className="h-10 rounded-xl border border-border bg-surface px-2" />
                  </label>
                  {e && <p className="w-full text-sm text-danger">{e}</p>}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="شبکه‌های اجتماعی" description="فقط لینک‌های https:// پذیرفته می‌شوند. ردیف‌های خالی نادیده گرفته می‌شوند.">
        <div className="space-y-3">
          {Array.from({ length: MAX_SOCIAL_LINKS }, (_, i) => {
            const link = settings.socialLinks[i];
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                <Field id={`social-${i}-label`} name={`social.${i}.label`} label={`عنوان لینک ${i + 1}`} placeholder="اینستاگرام" maxLength={40} defaultValue={link?.label ?? ""} error={err[`social.${i}.label`]} />
                <Field id={`social-${i}-url`} name={`social.${i}.url`} label={`آدرس لینک ${i + 1}`} dir="ltr" placeholder="https://" defaultValue={link?.url ?? ""} error={err[`social.${i}.url`]} />
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="فوتر و سئو">
        <TextArea id="footerText" name="footerText" label="متن فوتر" maxLength={1000} defaultValue={settings.footerText ?? ""} error={err.footerText} />
        <Field id="seoTitle" name="seoTitle" label="عنوان پیش‌فرض سئو (حداکثر ۷۰ کاراکتر)" maxLength={70} defaultValue={settings.seoTitle ?? ""} error={err.seoTitle} />
        <TextArea id="seoDescription" name="seoDescription" label="توضیح پیش‌فرض سئو (حداکثر ۱۷۰ کاراکتر)" maxLength={170} rows={2} defaultValue={settings.seoDescription ?? ""} error={err.seoDescription} />
      </Section>

      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" disabled={pending} className="shadow-card">
          {pending ? "در حال ذخیره…" : "ذخیره تنظیمات"}
        </Button>
      </div>
    </ActionForm>
  );
}
