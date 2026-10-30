"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "./image-input";

export function AddImageForm({ ownerKind, ownerId, action }: { ownerKind: string; ownerId: string; action: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={run} className="space-y-3" data-testid="add-image-form">
      <FormAlerts state={state} />
      <input type="hidden" name="ownerKind" value={ownerKind} />
      <input type="hidden" name="ownerId" value={ownerId} />
      <ImageInput prefix={`img-${ownerId}`} fileName="image" altName="imageAlt" label="تصویر جدید" current={null} fileError={err.image} altError={err.imageAlt} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        {pending ? "در حال بارگذاری…" : "افزودن تصویر"}
      </Button>
    </ActionForm>
  );
}
