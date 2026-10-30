"use client";

import { useActionState, useEffect, useRef } from "react";
import { createProductCategoryAction, createServiceCategoryAction, updateProductCategoryAction, updateServiceCategoryAction } from "@/lib/catalog/actions";
import { CATEGORY_ICONS } from "@/lib/catalog/icons";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type Category = { id: string; name: string; description: string | null; icon?: string; isActive: boolean };

/** Add/edit form for a service category (with icon) or a product category. */
export function CategoryForm({ kind, category }: { kind: "service" | "product"; category?: Category }) {
  const action = kind === "service" ? (category ? updateServiceCategoryAction : createServiceCategoryAction) : category ? updateProductCategoryAction : createProductCategoryAction;
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const p = category ? `cat-${category.id}` : `cat-new-${kind}`;
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (!category && state?.success) ref.current?.reset();
  }, [category, state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={run} className="space-y-3" data-testid={category ? "category-form" : "category-add-form"}>
      <FormAlerts state={state} />
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${p}-name`} name="name" label="نام دسته" required maxLength={100} defaultValue={category?.name} error={err.name} />
        {kind === "service" && (
          <Select id={`${p}-icon`} name="icon" label="آیکون" defaultValue={category?.icon ?? "scissors"} error={err.icon}>
            {Object.entries(CATEGORY_ICONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        )}
      </div>
      <Field id={`${p}-desc`} name="description" label="توضیح کوتاه (اختیاری)" maxLength={500} defaultValue={category?.description ?? ""} error={err.description} />
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox id={`${p}-active`} name="isActive" label="فعال" defaultChecked={category?.isActive ?? true} />
        <Button type="submit" size="sm" variant={category ? "secondary" : "primary"} disabled={pending} className="ms-auto">
          {pending ? "در حال ذخیره…" : category ? "ذخیره" : "افزودن"}
        </Button>
      </div>
    </ActionForm>
  );
}
