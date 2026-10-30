"use client";

import { useActionState, useEffect, useRef } from "react";
import { createBadgeAction, updateBadgeAction } from "@/lib/cms/content-actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "@/components/admin/image-input";

type Badge = { id: string; title: string; linkUrl: string | null; isPublished: boolean; image: { url: string; alt: string } };

/** Edit form when `badge` is given, otherwise the "add" form (image required). */
export function BadgeForm({ badge }: { badge?: Badge }) {
  const [state, action, pending] = useActionState<FormState, FormData>(badge ? updateBadgeAction : createBadgeAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const p = badge ? `bd-${badge.id}` : "bd-new";
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (!badge && state?.success) ref.current?.reset();
  }, [badge, state?.success, state?.at]);

  return (
    <ActionForm ref={ref} action={action} className="space-y-3" data-testid={badge ? "badge-form" : "badge-add-form"}>
      <FormAlerts state={state} />
      {badge && <input type="hidden" name="id" value={badge.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${p}-title`} name="title" label="عنوان نماد" required maxLength={100} defaultValue={badge?.title} error={err.title} />
        <Field id={`${p}-link`} name="linkUrl" label="لینک تأیید (https، اختیاری)" dir="ltr" placeholder="https://" maxLength={500} defaultValue={badge?.linkUrl ?? ""} error={err.linkUrl} />
      </div>
      <ImageInput prefix={p} fileName="image" altName="imageAlt" label={badge ? "تصویر جدید (اختیاری)" : "تصویر نماد"} current={badge?.image ?? null} fileError={err.image} altError={err.imageAlt} />
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox id={`${p}-published`} name="isPublished" label="منتشر شود" defaultChecked={badge?.isPublished ?? false} />
        <Button type="submit" size="sm" variant={badge ? "secondary" : "primary"} disabled={pending} className="ms-auto">
          {pending ? "در حال ذخیره…" : badge ? "ذخیره" : "افزودن"}
        </Button>
      </div>
    </ActionForm>
  );
}
