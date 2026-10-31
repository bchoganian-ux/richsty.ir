"use client";

import { useActionState, useMemo } from "react";
import {
  adjustWalletAction,
  completeRefundAction,
  markSettlementPaidAction,
  reverseTransactionAction,
  saveFinanceSettingsAction,
  setStylistCommissionAction,
  settleBookingAction,
  startBookingRefundAction,
} from "@/lib/finance/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type Act = (s: FormState, fd: FormData) => Promise<FormState>;

function Simple({ action, hidden, label, testId, children, danger, confirmText }: { action: Act; hidden: Record<string, string>; label: string; testId: string; children?: React.ReactNode; danger?: boolean; confirmText?: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  return (
    <ActionForm
      action={(fd) => {
        if (!confirmText || confirm(confirmText)) run(fd);
      }}
      className="space-y-2"
      data-testid={testId}
    >
      <FormAlerts state={state} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <Button type="submit" size="sm" variant={danger ? "danger" : "secondary"} disabled={pending}>
        {pending ? "…" : label}
      </Button>
    </ActionForm>
  );
}

export function StartBookingRefundForm({ id }: { id: string }) {
  return (
    <Simple action={startBookingRefundAction} hidden={{ id }} label="شروع بازپرداخت" testId="refund-start" danger confirmText="بازپرداخت این رزرو شروع شود؟">
      <Field id="refund-reason" name="reason" label="دلیل بازپرداخت" required maxLength={300} />
    </Simple>
  );
}

export function CompleteRefundForm({ kind, id }: { kind: "order" | "booking"; id: string }) {
  return (
    <Simple action={completeRefundAction} hidden={{ kind, id }} label="ثبت بازپرداخت" testId="refund-complete" danger confirmText="بازپرداخت ثبت شود؟ این کار فقط یک بار انجام می‌شود.">
      <Select id="refund-destination" name="destination" label="روش بازپرداخت" defaultValue="EXTERNAL">
        <option value="EXTERNAL">خارج از سیستم (واریز به کارت/حساب مشتری)</option>
        <option value="WALLET">به کیف پول مشتری در سایت</option>
      </Select>
      <Field id="refund-note" name="note" label="شماره پیگیری یا توضیح" maxLength={300} />
    </Simple>
  );
}

export function SettleBookingForm({ id }: { id: string }) {
  return <Simple action={settleBookingAction} hidden={{ id }} label="محاسبه تسویه آرایشگر" testId="settle-booking" />;
}

export function MarkSettlementPaidForm({ id }: { id: string }) {
  return (
    <Simple action={markSettlementPaidAction} hidden={{ id }} label="ثبت پرداخت به آرایشگر" testId="settlement-pay">
      <Field id={`ref-${id}`} name="reference" label="شماره پیگیری یا توضیح" required maxLength={100} />
    </Simple>
  );
}

export function ReverseTransactionForm({ id }: { id: string }) {
  return (
    <Simple action={reverseTransactionAction} hidden={{ id }} label="برگشت تراکنش" testId="reverse-txn" danger confirmText="یک تراکنش برگشتی ثبت شود؟">
      <Field id={`rev-${id}`} name="reason" label="دلیل برگشت" required maxLength={300} />
    </Simple>
  );
}

export function AdjustmentForm({ users }: { users: { id: string; name: string; role: "CUSTOMER" | "STYLIST" }[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(adjustWalletAction, undefined);
  // A fresh key per page view: double-clicking or re-submitting the same form posts once.
  const requestKey = useMemo(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`), [state?.at]);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-3" data-testid="adjustment-form">
      <FormAlerts state={state} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select id="adj-user" name="ownerId" label="کاربر" required error={err.ownerId}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.role === "STYLIST" ? "آرایشگر" : "مشتری"})
            </option>
          ))}
        </Select>
        <Select id="adj-type" name="walletType" label="کیف پول" defaultValue="CUSTOMER" error={err.walletType}>
          <option value="CUSTOMER">کیف پول مشتری</option>
          <option value="STYLIST">کیف پول آرایشگر</option>
        </Select>
        <Field id="adj-amount" name="amount" label="مبلغ (ریال؛ برای کسر با منفی)" required dir="ltr" inputMode="numeric" error={err.amount} />
        <Field id="adj-reason" name="reason" label="دلیل (الزامی)" required maxLength={300} error={err.reason} />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        ثبت اصلاحیه
      </Button>
    </ActionForm>
  );
}

export function FinanceSettingsForm({ s }: { s: { salonCommissionPercent: number | null; refundPolicyText: string | null; allowStylistWithdrawal: boolean } }) {
  const [state, run, pending] = useActionState<FormState, FormData>(saveFinanceSettingsAction, undefined);
  return (
    <ActionForm action={run} className="space-y-4" data-testid="finance-settings-form">
      <FormAlerts state={state} />
      <Field id="fs-pct" name="salonCommissionPercent" label="سهم سالن از هر نوبت (درصد؛ خالی = تسویه خودکار خاموش)" inputMode="numeric" dir="ltr" defaultValue={s.salonCommissionPercent ?? ""} error={state?.fieldErrors?.salonCommissionPercent} />
      <TextArea id="fs-refund" name="refundPolicyText" label="متن قوانین بازپرداخت (برای نمایش، تصمیم مدیر)" rows={4} maxLength={5000} defaultValue={s.refundPolicyText ?? ""} />
      <Checkbox id="fs-withdraw" name="allowStylistWithdrawal" label="آرایشگرها بتوانند درخواست برداشت ثبت کنند (هنوز پیاده‌سازی نشده)" defaultChecked={s.allowStylistWithdrawal} />
      <Button type="submit" disabled={pending}>
        ذخیره تنظیمات مالی
      </Button>
    </ActionForm>
  );
}

export function StylistCommissionForm({ stylistId, percent }: { stylistId: string; percent: number | null }) {
  const [state, run, pending] = useActionState<FormState, FormData>(setStylistCommissionAction, undefined);
  return (
    <ActionForm action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="stylistId" value={stylistId} />
      <label className="space-y-1 text-sm">
        <span className="block text-muted">درصد سالن (خالی = کلی)</span>
        <input name="percent" defaultValue={percent ?? ""} inputMode="numeric" dir="ltr" className="h-9 w-24 rounded-lg border border-border bg-surface px-2" />
      </label>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ذخیره
      </Button>
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
      {state?.success && <span className="text-xs text-success">{state.success}</span>}
    </ActionForm>
  );
}
