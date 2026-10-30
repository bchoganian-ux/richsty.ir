"use client";

import { useActionState, useEffect, useRef } from "react";
import { createHomeSectionAction, updateHomeSectionAction } from "@/lib/cms/content-actions";
import { HOME_SECTION_LABELS, HOME_SECTION_TYPES } from "@/lib/cms/content-schema";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type Section = { id: string; type: string; title: string; subtitle: string | null; body: string | null; ctaLabel: string | null; ctaHref: string | null; isActive: boolean };

/** Edit form when `section` is given, otherwise the "add" form. */
export function HomeSectionForm({ section }: { section?: Section }) {
  const [state, action, pending] = useActionState<FormState, FormData>(section ? updateHomeSectionAction : createHomeSectionAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const p = section ? `hs-${section.id}` : "hs-new";
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (!section && state?.success) ref.current?.reset();
  }, [section, state?.success, state?.at]);

  return (
    <ActionForm ref={ref} action={action} className="space-y-3" data-testid={section ? "home-section-form" : "home-section-add-form"}>
      <FormAlerts state={state} />
      {section && <input type="hidden" name="id" value={section.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select id={`${p}-type`} name="type" label="نوع بخش" defaultValue={section?.type ?? "INTRO"} error={err.type}>
          {HOME_SECTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {HOME_SECTION_LABELS[t]}
            </option>
          ))}
        </Select>
        <Field id={`${p}-title`} name="title" label="عنوان" required maxLength={120} defaultValue={section?.title} error={err.title} />
      </div>
      <Field id={`${p}-subtitle`} name="subtitle" label="زیرعنوان (اختیاری)" maxLength={200} defaultValue={section?.subtitle ?? ""} error={err.subtitle} />
      <TextArea id={`${p}-body`} name="body" label="متن (اختیاری)" rows={3} maxLength={5000} defaultValue={section?.body ?? ""} error={err.body} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${p}-ctaLabel`} name="ctaLabel" label="متن دکمه (اختیاری)" maxLength={40} defaultValue={section?.ctaLabel ?? ""} error={err.ctaLabel} />
        <Field id={`${p}-ctaHref`} name="ctaHref" label="آدرس دکمه" dir="ltr" placeholder="/register" maxLength={500} defaultValue={section?.ctaHref ?? ""} error={err.ctaHref} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox id={`${p}-active`} name="isActive" label="فعال" defaultChecked={section?.isActive ?? true} />
        <Button type="submit" size="sm" variant={section ? "secondary" : "primary"} disabled={pending} className="ms-auto">
          {pending ? "در حال ذخیره…" : section ? "ذخیره" : "افزودن"}
        </Button>
      </div>
    </ActionForm>
  );
}
