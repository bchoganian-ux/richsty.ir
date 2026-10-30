"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { addToCartAction, changeOrderStatusAction, checkoutAction, updateCartAction } from "@/lib/shop/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

const qtyInput = "h-11 w-20 rounded-xl border border-border bg-surface px-2 text-center";

export function AddToCartForm({ productId, max }: { productId: string; max: number }) {
  const [state, run, pending] = useActionState<FormState, FormData>(addToCartAction, undefined);
  return (
    <div className="space-y-2" data-testid="add-to-cart">
      <FormAlerts state={state} />
      <ActionForm action={run} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="productId" value={productId} />
        <label className="sr-only" htmlFor="add-qty">
          تعداد
        </label>
        <input id="add-qty" name="quantity" type="number" min={1} max={max} defaultValue={1} className={qtyInput} dir="ltr" />
        <Button type="submit" disabled={pending}>
          {pending ? "…" : "افزودن به سبد"}
        </Button>
        {state?.success && (
          <Link href="/cart" className="text-sm text-accent-text underline underline-offset-4">
            مشاهده سبد
          </Link>
        )}
      </ActionForm>
    </div>
  );
}

export function CartLineForm({ productId, quantity, name }: { productId: string; quantity: number; name: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(updateCartAction, undefined);
  return (
    <div className="space-y-1">
      <ActionForm action={run} className="flex items-center gap-2">
        <input type="hidden" name="productId" value={productId} />
        <input name="quantity" type="number" min={0} max={20} defaultValue={quantity} aria-label={`تعداد ${name}`} className="h-9 w-16 rounded-lg border border-border bg-surface px-1 text-center text-sm" dir="ltr" />
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          به‌روزرسانی
        </Button>
      </ActionForm>
      {state?.error && <p className="text-xs text-danger">{state.error}</p>}
    </div>
  );
}

export function CheckoutForm({ phone }: { phone: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(checkoutAction, undefined);
  const [mode, setMode] = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="checkout-form">
      <FormAlerts state={state} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">روش تحویل</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="fulfillment" value="PICKUP" checked={mode === "PICKUP"} onChange={() => setMode("PICKUP")} />
          تحویل حضوری در سالن
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="fulfillment" value="DELIVERY" checked={mode === "DELIVERY"} onChange={() => setMode("DELIVERY")} />
          ارسال به آدرس
        </label>
      </fieldset>
      <Field id="co-phone" name="contactPhone" label="شماره تماس" required inputMode="tel" dir="ltr" defaultValue={phone} error={err.contactPhone} />
      {mode === "DELIVERY" && <TextArea id="co-address" name="address" label="آدرس کامل" required rows={3} maxLength={500} error={err.address} />}
      <TextArea id="co-note" name="customerNote" label="توضیحات (اختیاری)" rows={2} maxLength={1000} error={err.customerNote} />
      <p className="rounded-xl bg-surface-2 p-3 text-xs leading-6 text-muted">
        پرداخت آنلاین هنوز فعال نیست. سفارش با وضعیت «در انتظار پرداخت» ثبت می‌شود و مجموعه برای هماهنگی پرداخت با شما تماس می‌گیرد. هزینه ارسال در این مرحله محاسبه نمی‌شود.
      </p>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "در حال ثبت…" : "ثبت سفارش"}
      </Button>
    </ActionForm>
  );
}

export function OrderTransitionButton({ id, to, label, reason, danger }: { id: string; to: string; label: string; reason: "required" | "optional" | "none"; danger?: boolean }) {
  const [state, run, pending] = useActionState<FormState, FormData>(changeOrderStatusAction, undefined);
  const [open, setOpen] = useState(reason === "none");
  return (
    <div className="space-y-2" data-testid={`order-transition-${to}`}>
      <FormAlerts state={state} />
      {open ? (
        <ActionForm
          action={(fd) => {
            if (!danger || confirm(`${label}؟`)) run(fd);
          }}
          className="space-y-2"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={to} />
          {reason !== "none" && <TextArea id={`ot-${to}-reason`} name="reason" label={reason === "required" ? "دلیل" : "توضیح (اختیاری)"} rows={2} maxLength={500} />}
          <Button type="submit" size="sm" variant={danger ? "danger" : "primary"} disabled={pending}>
            {pending ? "…" : label}
          </Button>
        </ActionForm>
      ) : (
        <Button type="button" size="sm" variant={danger ? "danger" : "primary"} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
    </div>
  );
}
