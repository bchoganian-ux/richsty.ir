"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addBookingPhotoAction, changeBookingStatusAction, setPaymentStatusAction } from "@/lib/booking/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "@/components/admin/image-input";

/** One status-change button; asks for a reason when needed (or optional for admins). */
export function TransitionButton({
  id,
  to,
  label,
  reason,
  approve,
  variant = "secondary",
  confirmText,
}: {
  id: string;
  to: string;
  label: string;
  reason: "required" | "optional" | "none";
  approve?: "1" | "0";
  variant?: "primary" | "secondary" | "danger";
  confirmText?: string;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(changeBookingStatusAction, undefined);
  const [open, setOpen] = useState(false);
  const testId = `transition-${to}${approve ? `-${approve}` : ""}`;
  const form = (
    <ActionForm
      action={(fd) => {
        if (!confirmText || confirm(confirmText)) run(fd);
      }}
      className="space-y-2"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      {approve && <input type="hidden" name="approve" value={approve} />}
      {reason !== "none" && (
        <TextArea id={`${testId}-reason`} name="reason" label={reason === "required" ? "دلیل" : "توضیح (اختیاری)"} rows={2} maxLength={500} required={reason === "required"} />
      )}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? "…" : label}
      </Button>
    </ActionForm>
  );
  return (
    <div className="space-y-2" data-testid={testId}>
      <FormAlerts state={state} />
      {reason === "none" ? (
        form
      ) : open ? (
        form
      ) : (
        <Button type="button" size="sm" variant={variant} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
    </div>
  );
}

export function BookingPhotoForm({ id, kind }: { id: string; kind: "BEFORE" | "AFTER" }) {
  const [state, run, pending] = useActionState<FormState, FormData>(addBookingPhotoAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={run} className="space-y-3" data-testid={`photo-form-${kind}`}>
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <ImageInput prefix={`bp-${kind}`} fileName="photo" altName="photoAlt" label={kind === "AFTER" ? "عکس «بعد»" : "عکس «قبل»"} current={null} fileError={err.photo} altError={err.photoAlt} />
      <p className="text-xs text-muted">عکس‌ها خصوصی‌اند و فقط برای مشتری، آرایشگر همین نوبت و مدیر قابل مشاهده‌اند.</p>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        {pending ? "در حال بارگذاری…" : "افزودن عکس"}
      </Button>
    </ActionForm>
  );
}

const PAYMENT_LABELS = { UNPAID: "پرداخت‌نشده", PAID: "پرداخت‌شده (ثبت دستی)", REFUND_PENDING: "در انتظار بازپرداخت", REFUNDED: "بازپرداخت‌شده" } as const;
export { PAYMENT_LABELS };

export function PaymentStatusForm({ id, status }: { id: string; status: keyof typeof PAYMENT_LABELS }) {
  const [state, run, pending] = useActionState<FormState, FormData>(setPaymentStatusAction, undefined);
  return (
    <ActionForm action={run} className="space-y-3" data-testid="payment-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <Select id="paymentStatus" name="paymentStatus" label="وضعیت پرداخت (فقط ثبت؛ درگاه پرداخت هنوز وصل نیست)" defaultValue={status}>
        {Object.entries(PAYMENT_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ثبت وضعیت پرداخت
      </Button>
    </ActionForm>
  );
}

export { Field };
