"use client";

import { useActionState } from "react";
import { createPageAction } from "@/lib/cms/content-actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

export function NewPageForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createPageAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={action} className="space-y-3" data-testid="new-page-form">
      <FormAlerts state={state} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="new-page-title" name="title" label="عنوان" required maxLength={120} error={err.title} />
        <Field id="new-page-slug" name="slug" label="نامک (آدرس)" required dir="ltr" placeholder="terms" maxLength={80} error={err.slug} />
        <Select id="new-page-kind" name="kind" label="نوع" defaultValue="CUSTOM" error={err.kind}>
          <option value="LEGAL">قوانین و مقررات</option>
          <option value="CUSTOM">صفحه دلخواه</option>
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "در حال ساخت…" : "ساخت صفحه"}
      </Button>
    </ActionForm>
  );
}
