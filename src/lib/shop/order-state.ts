// Shop order state machine: the only place that decides which order status changes are allowed.

export const ORDER_STATUSES = ["PENDING_PAYMENT", "PAID", "PROCESSING", "SHIPPED", "READY_FOR_PICKUP", "DELIVERED", "CANCELLED", "REFUND_PENDING", "REFUNDED"] as const;
export type OrderStatusName = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatusName, string> = {
  PENDING_PAYMENT: "در انتظار پرداخت",
  PAID: "پرداخت‌شده",
  PROCESSING: "در حال آماده‌سازی",
  SHIPPED: "ارسال‌شده",
  READY_FOR_PICKUP: "آماده تحویل در سالن",
  DELIVERED: "تحویل‌شده",
  CANCELLED: "لغوشده",
  REFUND_PENDING: "در انتظار بازپرداخت",
  REFUNDED: "بازپرداخت‌شده",
};

export type OrderParty = "CUSTOMER" | "ADMIN";
type Ctx = { fulfillment: "PICKUP" | "DELIVERY"; reason?: string | null; viaFinance?: boolean };

type Rule = { from: OrderStatusName; to: OrderStatusName; parties: OrderParty[]; label: string; check?: (c: Ctx) => string | null; reasonRequired?: boolean; restock?: boolean; financeOnly?: boolean };

const delivery = (c: Ctx) => (c.fulfillment === "DELIVERY" ? null : "این سفارش تحویل حضوری است.");
const pickup = (c: Ctx) => (c.fulfillment === "PICKUP" ? null : "این سفارش ارسالی است.");

/**
 * PAID: set by a verified online payment (payments service) or recorded manually by an admin with a reason
 * (posts a MANUAL_PAYMENT ledger entry). REFUNDED: only through the finance refund service (posts the refund).
 * `restock`: goods were never handed over, so the reserved stock goes back (once per order).
 */
export const ORDER_TRANSITIONS: Rule[] = [
  { from: "PENDING_PAYMENT", to: "PAID", parties: ["ADMIN"], label: "ثبت پرداخت (دستی)", reasonRequired: true },
  { from: "PENDING_PAYMENT", to: "CANCELLED", parties: ["CUSTOMER", "ADMIN"], label: "لغو سفارش", restock: true },
  { from: "PAID", to: "PROCESSING", parties: ["ADMIN"], label: "شروع آماده‌سازی" },
  { from: "PAID", to: "REFUND_PENDING", parties: ["ADMIN"], label: "لغو و بازپرداخت", reasonRequired: true, restock: true },
  { from: "PROCESSING", to: "SHIPPED", parties: ["ADMIN"], label: "ثبت ارسال", check: delivery },
  { from: "PROCESSING", to: "READY_FOR_PICKUP", parties: ["ADMIN"], label: "آماده تحویل در سالن", check: pickup },
  { from: "PROCESSING", to: "REFUND_PENDING", parties: ["ADMIN"], label: "لغو و بازپرداخت", reasonRequired: true, restock: true },
  { from: "SHIPPED", to: "DELIVERED", parties: ["ADMIN"], label: "ثبت تحویل" },
  { from: "READY_FOR_PICKUP", to: "DELIVERED", parties: ["ADMIN"], label: "ثبت تحویل" },
  { from: "REFUND_PENDING", to: "REFUNDED", parties: ["ADMIN"], label: "ثبت بازپرداخت انجام‌شده", financeOnly: true },
];

export type OrderCheck = { ok: true; noop: true } | { ok: true; noop: false; rule: Rule } | { ok: false; error: string };

/** Repeating the current status is a no-op (idempotent). */
export function checkOrderTransition(from: OrderStatusName, to: OrderStatusName, party: OrderParty, c: Ctx): OrderCheck {
  if (from === to) return { ok: true, noop: true };
  const rule = ORDER_TRANSITIONS.find((r) => r.from === from && r.to === to);
  if (!rule) return { ok: false, error: "این تغییر وضعیت مجاز نیست." };
  if (!rule.parties.includes(party)) return { ok: false, error: "شما اجازه این تغییر وضعیت را ندارید." };
  if (rule.reasonRequired && !c.reason?.trim()) return { ok: false, error: "دلیل را وارد کنید." };
  if (rule.financeOnly && !c.viaFinance) return { ok: false, error: "بازپرداخت را از فرم «بازپرداخت» ثبت کنید (ثبت در دفتر مالی)." };
  const err = rule.check?.(c);
  return err ? { ok: false, error: err } : { ok: true, noop: false, rule };
}

export function availableOrderTransitions(from: OrderStatusName, party: OrderParty, fulfillment: "PICKUP" | "DELIVERY") {
  return ORDER_TRANSITIONS.filter((r) => r.from === from && r.parties.includes(party) && !r.financeOnly && !r.check?.({ fulfillment }));
}
