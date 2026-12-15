import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { financeTransaction, postInTx } from "@/lib/finance/ledger";
import { getGateway, siteBaseUrl, type PaymentGateway } from "./gateway";
import { notify } from "@/lib/notifications/service";


export class PaymentError extends Error {}

type Customer = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER"; ip?: string | null };
export type Target = { purpose: "ORDER"; id: string } | { purpose: "BOOKING"; id: string };

/** Amount due for a payable target owned by the customer, or an error. Amounts always come from the DB. */
async function payable(target: Target, customer: Customer) {
  if (customer.role !== "CUSTOMER") throw new PaymentError("پرداخت فقط با حساب مشتری ممکن است.");
  if (target.purpose === "ORDER") {
    const o = await db.order.findUnique({ where: { id: target.id }, select: { customerId: true, status: true, totalRials: true } });
    if (!o || o.customerId !== customer.id) throw new PaymentError("سفارش پیدا نشد.");
    if (o.status !== "PENDING_PAYMENT") throw new PaymentError("این سفارش در انتظار پرداخت نیست.");
    return o.totalRials;
  }
  const b = await db.booking.findUnique({ where: { id: target.id }, select: { customerId: true, status: true, paymentStatus: true, priceRials: true } });
  if (!b || b.customerId !== customer.id) throw new PaymentError("رزرو پیدا نشد.");
  if (b.paymentStatus !== "UNPAID") throw new PaymentError("این رزرو قبلاً پرداخت شده یا در حال بازپرداخت است.");
  if (["REJECTED", "CANCELLED", "NO_SHOW"].includes(b.status)) throw new PaymentError("این رزرو قابل پرداخت نیست.");
  return b.priceRials;
}

const targetPath = (t: { purpose: "ORDER" | "BOOKING"; orderId: string | null; bookingId: string | null }) =>
  t.purpose === "ORDER" ? `/account/orders/${t.orderId}` : `/account/bookings/${t.bookingId}`;

/** Creates a payment at the provider and returns where to send the customer. */
export async function startPayment(target: Target, customer: Customer, gateway: PaymentGateway | null = getGateway()) {
  if (!gateway) throw new PaymentError("پرداخت آنلاین هنوز فعال نیست.");
  const amount = await payable(target, customer);
  if (amount <= 0n) throw new PaymentError("مبلغ قابل پرداخت صفر است.");
  const payment = await db.payment.create({
    data: {
      provider: gateway.name,
      purpose: target.purpose,
      orderId: target.purpose === "ORDER" ? target.id : null,
      bookingId: target.purpose === "BOOKING" ? target.id : null,
      customerId: customer.id,
      amountRials: amount,
      status: "INITIATED",
    },
  });
  const res = await gateway.createPayment({ amountRials: amount, callbackUrl: `${siteBaseUrl()}/payments/callback`, description: `RichStyle ${target.purpose} ${target.id}` });
  await db.payment.update({ where: { id: payment.id }, data: { authority: res.authority, status: "PENDING" } });
  await audit({ action: "payment.started", actorId: customer.id, targetType: "Payment", targetId: payment.id, ip: customer.ip, meta: { purpose: target.purpose, amountRials: amount.toString(), provider: gateway.name } });
  return { paymentId: payment.id, redirectUrl: res.redirectUrl };
}

export type CallbackResult = { outcome: "verified" | "already" | "failed" | "cancelled" | "unknown"; path: string };

/**
 * Handles the provider's redirect. The query is only a hint: success is decided by server-side
 * verification with the provider (amount must match). The payment row is locked, so repeated or
 * parallel callbacks apply at most once: one ledger transaction, one PAID change.
 */
export async function handleCallback(query: Record<string, string>, gateway: PaymentGateway | null = getGateway()): Promise<CallbackResult> {
  const authority = (query.authority ?? query.Authority ?? "").slice(0, 128);
  const rawHash = createHash("sha256").update(JSON.stringify(Object.entries(query).sort())).digest("hex");
  const p = authority ? await db.payment.findUnique({ where: { authority } }) : null;
  if (!p) return { outcome: "unknown", path: "/" };
  const path = targetPath(p);
  if (p.status !== "PENDING") return { outcome: p.status === "VERIFIED" ? "already" : p.status === "CANCELLED" ? "cancelled" : "failed", path };
  if (!gateway || gateway.name !== p.provider) return { outcome: "failed", path };

  const userSaysOk = (query.status ?? query.Status ?? "").toUpperCase() === "OK";
  if (!userSaysOk) {
    const r = await db.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "CANCELLED", rawCallbackHash: rawHash, failureReason: "cancelled_by_customer" } });
    if (r.count) await audit({ action: "payment.cancelled", targetType: "Payment", targetId: p.id });
    return { outcome: "cancelled", path };
  }

  const v = await gateway.verify({ authority, amountRials: p.amountRials });
  const ok = v.ok && v.amountRials === p.amountRials;
  const result = await financeTransaction(async (tx) => {
    const rows = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM Payment WHERE id = ${p.id} FOR UPDATE`;
    if (rows[0]?.status !== "PENDING") return rows[0]?.status === "VERIFIED" ? "already" : "failed";
    if (!ok) {
      await tx.payment.update({ where: { id: p.id }, data: { status: "FAILED", rawCallbackHash: rawHash, failureReason: v.ok ? "amount_mismatch" : v.error.slice(0, 200) } });
      return "failed";
    }
    await tx.payment.update({ where: { id: p.id }, data: { status: "VERIFIED", refId: v.refId, verifiedAt: new Date(), rawCallbackHash: rawHash } });
    await postInTx(tx, {
      type: "PAYMENT",
      idempotencyKey: `payment:${p.id}`,
      description: `پرداخت آنلاین (${p.provider}) ${v.refId}`,
      entries: [
        { wallet: { type: "GATEWAY_CLEARING" }, amount: -p.amountRials },
        { wallet: { type: "SALON_REVENUE" }, amount: p.amountRials },
      ],
      paymentId: p.id,
      orderId: p.orderId,
      bookingId: p.bookingId,
    });
    if (p.orderId) {
      const changed = await tx.order.updateMany({ where: { id: p.orderId, status: "PENDING_PAYMENT" }, data: { status: "PAID" } });
      if (changed.count) await tx.orderStatusHistory.create({ data: { orderId: p.orderId, fromStatus: "PENDING_PAYMENT", toStatus: "PAID", reason: `پرداخت آنلاین، کد پیگیری ${v.refId}` } });
      else await tx.payment.update({ where: { id: p.id }, data: { failureReason: "paid_but_order_not_payable" } });
    }
    if (p.bookingId) {
      const changed = await tx.booking.updateMany({ where: { id: p.bookingId, paymentStatus: "UNPAID" }, data: { paymentStatus: "PAID" } });
      if (!changed.count) await tx.payment.update({ where: { id: p.id }, data: { failureReason: "paid_but_booking_not_payable" } });
    }
    await notify(tx, {
      userId: p.customerId,
      type: "payment.verified",
      title: "پرداخت شما تأیید شد",
      body: `کد پیگیری ${v.refId}`,
      link: p.orderId ? `/account/orders/${p.orderId}` : `/account/bookings/${p.bookingId}`,
    });
    return "verified";
  });
  await audit({
    action: result === "verified" ? "payment.verified" : "payment.failed",
    targetType: "Payment",
    targetId: p.id,
    meta: result === "verified" ? { amountRials: p.amountRials.toString() } : { reason: v.ok ? "amount_mismatch" : v.error },
  });
  return { outcome: result as CallbackResult["outcome"], path };
}

// ---- Manual payments (admin only; reason required; creates a proper ledger entry) ----

/** Ledger part of a manual payment, used inside the caller's locked transaction. */
export async function postManualPayment(tx: Parameters<typeof postInTx>[0], input: { orderId?: string; bookingId?: string; amountRials: bigint; reason: string; actorId: string }) {
  const key = input.orderId ? `manual:order:${input.orderId}` : `manual:booking:${input.bookingId}`;
  return postInTx(tx, {
    type: "MANUAL_PAYMENT",
    idempotencyKey: key,
    description: `پرداخت ثبت‌شده توسط مدیر: ${input.reason}`,
    entries: [
      { wallet: { type: "CASH_CLEARING" }, amount: -input.amountRials },
      { wallet: { type: "SALON_REVENUE" }, amount: input.amountRials },
    ],
    createdById: input.actorId,
    orderId: input.orderId ?? null,
    bookingId: input.bookingId ?? null,
  });
}

export function onlinePaymentEnabled() {
  return getGateway() !== null;
}
