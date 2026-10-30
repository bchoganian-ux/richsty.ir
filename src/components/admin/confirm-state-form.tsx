"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlerts } from "@/components/ui/form-alerts";

/** Button that asks for confirmation, then runs a FormState server action and shows its result. */
export function ConfirmStateForm({
  action,
  fields,
  label,
  confirmText,
  variant = "secondary",
  testId,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  label: string;
  confirmText?: string;
  variant?: "primary" | "secondary" | "danger";
  testId?: string;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  return (
    <div className="space-y-2" data-testid={testId}>
      <FormAlerts state={state} />
      <ActionForm
        action={(fd) => {
          if (!confirmText || confirm(confirmText)) run(fd);
        }}
      >
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <Button type="submit" size="sm" variant={variant} disabled={pending}>
          {label}
        </Button>
      </ActionForm>
    </div>
  );
}
