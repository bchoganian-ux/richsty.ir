"use client";

import { useActionState } from "react";
import { startPaymentAction } from "@/lib/payments/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { FormAlerts } from "@/components/ui/form-alerts";

/** "Pay online" for the customer's own order/booking, or a clear notice when no gateway is configured. */
export function PayButton({ purpose, id, enabled }: { purpose: "ORDER" | "BOOKING"; id: string; enabled: boolean }) {
  const [state, run, pending] = useActionState<FormState, FormData>(startPaymentAction, undefined);
  if (!enabled)
    return (
      <p className="rounded-xl bg-surface-2 p-3 text-xs leading-6 text-muted" data-testid="payment-disabled">
        پرداخت آنلاین هنوز فعال نیست. برای پرداخت با مجموعه هماهنگ کنید؛ پرداخت پس از دریافت توسط مدیر ثبت می‌شود.
      </p>
    );
  return (
    <div className="space-y-2" data-testid="pay-online">
      <FormAlerts state={state} />
      <ActionForm action={run}>
        <input type="hidden" name="purpose" value={purpose} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" disabled={pending}>
          {pending ? "در حال اتصال به درگاه…" : "پرداخت آنلاین"}
        </Button>
      </ActionForm>
    </div>
  );
}
