"use client";

import { useActionState, useEffect, useRef } from "react";
import { Trash2 } from "lucide-react";
import { createMenuItemAction, deleteMenuItemAction, updateMenuItemAction } from "@/lib/cms/actions";
import { MENU_LOCATION_LABELS, MENU_LOCATIONS, type MenuLocationName } from "@/lib/cms/schema";
import type { AdminMenuItem } from "@/lib/cms/queries";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, Field } from "@/components/ui/field";

/** Edit form when `item` is given, otherwise the "add" form for `location`. */
export function MenuItemForm({ item, location }: { item?: AdminMenuItem; location?: MenuLocationName }) {
  const [state, action, pending] = useActionState<FormState, FormData>(item ? updateMenuItemAction : createMenuItemAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const p = item ? `m-${item.id}` : `new-${location}`;
  const err = state?.fieldErrors ?? {};

  // Clear the "add" form after a successful create.
  useEffect(() => {
    if (!item && state?.success) ref.current?.reset();
  }, [item, state?.success, state?.at]);

  return (
    <ActionForm ref={ref} action={action} className="space-y-3" data-testid={item ? "menu-edit-form" : `menu-add-form-${location}`}>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${p}-label`} name="label" label="عنوان" required maxLength={60} defaultValue={item?.label} error={err.label} />
        <Field id={`${p}-href`} name="href" label="آدرس لینک" required dir="ltr" placeholder="/about" maxLength={500} defaultValue={item?.href} error={err.href} />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {item ? (
          <label className="flex items-center gap-2 text-sm">
            محل
            <select name="location" defaultValue={item.location} className="h-9 rounded-xl border border-border bg-surface px-2">
              {MENU_LOCATIONS.map((l) => (
                <option key={l} value={l}>
                  {MENU_LOCATION_LABELS[l]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="location" value={location} />
        )}
        <Checkbox id={`${p}-active`} name="isActive" label="فعال" defaultChecked={item?.isActive ?? true} />
        <Checkbox id={`${p}-newtab`} name="openInNewTab" label="باز شدن در زبانه جدید" defaultChecked={item?.openInNewTab ?? false} />
        <Button type="submit" size="sm" variant={item ? "secondary" : "primary"} disabled={pending} className="ms-auto">
          {pending ? "در حال ذخیره…" : item ? "ذخیره" : "افزودن"}
        </Button>
      </div>
    </ActionForm>
  );
}

export function DeleteMenuItemButton({ id, label }: { id: string; label: string }) {
  return (
    <form action={deleteMenuItemAction} onSubmit={(e) => { if (!confirm(`لینک «${label}» حذف شود؟`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-label={`حذف ${label}`} title="حذف" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-danger hover:bg-danger-bg">
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}
