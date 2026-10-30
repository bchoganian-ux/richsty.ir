"use client";

import { useActionState } from "react";
import { createBookingAction, requestRescheduleAction } from "@/lib/booking/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "@/components/admin/image-input";

export type SlotOption = { iso: string; label: string };

function Slots({ slots }: { slots: SlotOption[] }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">زمان شروع</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="slot-list">
        {slots.map((s) => (
          <label key={s.iso} className="cursor-pointer">
            <input type="radio" name="startsAt" value={s.iso} className="peer sr-only" required />
            <span className="block rounded-xl border border-border py-2 text-center text-sm peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-fg peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
              {s.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Final booking step: choose a slot, optional note and "before" photo. */
export function BookingSlotForm({ slots, hidden }: { slots: SlotOption[]; hidden: Record<string, string> }) {
  const [state, run, pending] = useActionState<FormState, FormData>(createBookingAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-5" data-testid="booking-form">
      <FormAlerts state={state} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Slots slots={slots} />
      <TextArea id="booking-note" name="note" label="یادداشت برای آرایشگر (اختیاری)" rows={2} maxLength={1000} error={err.note} />
      <ImageInput prefix="booking" fileName="photo" altName="photoAlt" label="عکس فعلی مو/پوست (اختیاری، خصوصی)" current={null} fileError={err.photo} altError={err.photoAlt} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "در حال ثبت…" : "ثبت رزرو"}
      </Button>
    </ActionForm>
  );
}

export function RescheduleForm({ id, slots }: { id: string; slots: SlotOption[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(requestRescheduleAction, undefined);
  return (
    <ActionForm action={run} className="space-y-5" data-testid="reschedule-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <Slots slots={slots} />
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ثبت…" : "ارسال درخواست تغییر زمان"}
      </Button>
    </ActionForm>
  );
}
