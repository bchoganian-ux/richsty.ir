import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { financeTransaction, LedgerError, postInTx, reverseInTx, type Tx } from "./ledger";
import { checkOrderTransition, type OrderStatusName } from "@/lib/shop/order-state";
import { notify } from "@/lib/notifications/service";
import { formatMoney } from "@/lib/money";

// Settlements, refunds and adjustments. Business rules the owner has not decided are OFF by default:
// no commission percent -> no settlements; refunds and adjustments are admin-only with a reason.

export class FinanceError extends Error {}
type Actor = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER"; ip?: string | null };
const adminOnly = (a: Actor) => {
  if (a.role !== "SUPER_ADMIN") throw new FinanceError("فقط مدیر کل.");
};

// ---- Settings ----

export type FinanceSettings = { salonCommissionPercent: number | null; refundPolicyText: string | null; allowStylistWithdrawal: boolean };

export async function getFinanceSettings(): Promise<FinanceSettings> {
  const s = await db.financeSetting.findUnique({ where: { id: "finance" } });
  return { salonCommissionPercent: s?.salonCommissionPercent ?? null, refundPolicyText: s?.refundPolicyText ?? null, allowStylistWithdrawal: s?.allowStylistWithdrawal ?? false };
}

export async function saveFinanceSettings(input: FinanceSettings, actor: Actor) {
  adminOnly(actor);
  if (input.salonCommissionPercent !== null && (!Number.isInteger(input.salonCommissionPercent) || input.salonCommissionPercent < 0 || input.salonCommissionPercent > 100))
    throw new FinanceError("درصد باید عدد صحیح بین ۰ و ۱۰۰ باشد.");
  await db.financeSetting.upsert({ where: { id: "finance" }, create: { id: "finance", ...input }, update: input });
  await audit({ action: "finance.settings_updated", actorId: actor.id, targetType: "FinanceSetting", targetId: "finance", ip: actor.ip, meta: input });
}

/** Per-stylist override (null removes it). */
export async function setStylistCommission(stylistId: string, percent: number | null, actor: Actor) {
  adminOnly(actor);
  if (!(await db.user.findFirst({ where: { id: stylistId, role: "STYLIST" }, select: { id: true } }))) throw new FinanceError("آرایشگر پیدا نشد.");
  if (percent === null) await db.stylistCommission.deleteMany({ where: { stylistId } });
  else {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new FinanceError("درصد باید عدد صحیح بین ۰ و ۱۰۰ باشد.");
    await db.stylistCommission.upsert({ where: { stylistId }, create: { stylistId, salonCommissionPercent: percent }, update: { salonCommissionPercent: percent } });
  }
  await audit({ action: "finance.settings_updated", actorId: actor.id, targetType: "StylistCommission", targetId: stylistId, ip: actor.ip, meta: { percent } });
}

/** Salon commission for a stylist: individual override -> stylist's salon default -> global; null = settlements disabled. */
export async function commissionFor(stylistId: string, client: Tx | typeof db = db) {
  const o = await client.stylistCommission.findUnique({ where: { stylistId } });
  if (o) return o.salonCommissionPercent;
  const u = await client.user.findUnique({
    where: { id: stylistId },
    select: { salon: { select: { defaultStylistCommissionPercent: true } } },
  });
  if (u?.salon) return u.salon.defaultStylistCommissionPercent;
  return (await client.financeSetting.findUnique({ where: { id: "finance" } }))?.salonCommissionPercent ?? null;
}

/** Integer split: commission rounded down (in the stylist's favour); net = gross - commission. */
export function splitGross(gross: bigint, salonPercent: number) {
  const commission = (gross * BigInt(salonPercent)) / 100n;
  return { commission, net: gross - commission };
}

/** Net amount this target paid into SALON_REVENUE via payments (online/manual) minus refunds/reversals. */
async function paidIntoSalon(tx: Tx, where: { bookingId?: string; orderId?: string }) {
  const rows = await tx.ledgerEntry.findMany({
    where: { wallet: { type: "SALON_REVENUE" }, transaction: { ...where, type: { in: ["PAYMENT", "MANUAL_PAYMENT", "REFUND", "REVERSAL"] } } },
    select: { amount: true },
  });
  return rows.reduce((s, r) => s + r.amount, 0n);
}

// ---- Settlements ----

/**
 * Creates the stylist settlement for a COMPLETED + PAID booking when a commission is configured.
 * Idempotent (unique bookingId + ledger key booking:<id>:settle), safe under parallel calls.
 * Returns null when not applicable (rules not configured, not paid, not completed).
 */
export async function settleBooking(bookingId: string, actorId: string | null = null) {
  const s = await financeTransaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; stylistId: string; status: string; paymentStatus: string }[]>`SELECT id, stylistId, status, paymentStatus FROM Booking WHERE id = ${bookingId} FOR UPDATE`;
    const b = rows[0];
    if (!b || b.status !== "COMPLETED" || b.paymentStatus !== "PAID") return null;
    const existing = await tx.settlement.findUnique({ where: { bookingId } });
    if (existing) return { settlement: existing, created: false };
    const percent = await commissionFor(b.stylistId, tx);
    if (percent === null) return null;
    const gross = await paidIntoSalon(tx, { bookingId });
    if (gross <= 0n) return null;
    const { commission, net } = splitGross(gross, percent);
    const settlement = await tx.settlement.create({ data: { bookingId, stylistId: b.stylistId, grossRials: gross, salonCommissionPercent: percent, commissionRials: commission, netRials: net } });
    if (net > 0n)
      await postInTx(tx, {
        type: "SETTLEMENT",
        idempotencyKey: `booking:${bookingId}:settle`,
        description: `سهم آرایشگر (${100 - percent}٪) از نوبت`,
        entries: [
          { wallet: { type: "SALON_REVENUE" }, amount: -net },
          { wallet: { type: "STYLIST", ownerId: b.stylistId }, amount: net },
        ],
        createdById: actorId,
        bookingId,
      });
    await notify(tx, { userId: b.stylistId, type: "settlement.created", title: "سهم شما از یک نوبت ثبت شد", body: `مبلغ: ${formatMoney(net)}`, link: "/stylist/wallet" });
    return { settlement, created: true };
  });
  if (s?.created)
    await audit({ action: "finance.settlement_created", actorId, targetType: "Settlement", targetId: s.settlement.id, meta: { bookingId, net: s.settlement.netRials.toString() } });
  return s?.settlement ?? null;
}

/** Never throws (called after a booking completes or gets paid). */
export async function settleBookingSafely(bookingId: string) {
  try {
    await settleBooking(bookingId);
  } catch (error) {
    logger.error("settlement failed", { error, bookingId });
  }
}

/** Admin records that the stylist share was paid out (outside the system). Once only. */
export async function markSettlementPaid(id: string, reference: string, actor: Actor) {
  adminOnly(actor);
  if (!reference.trim()) throw new FinanceError("شماره پیگیری یا توضیح پرداخت را وارد کنید.");
  const changed = await financeTransaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; status: string; stylistId: string; netRials: bigint }[]>`SELECT id, status, stylistId, netRials FROM Settlement WHERE id = ${id} FOR UPDATE`;
    const s = rows[0];
    if (!s) throw new FinanceError("تسویه پیدا نشد.");
    if (s.status === "PAID") return false;
    const net = BigInt(s.netRials);
    if (net > 0n)
      await postInTx(tx, {
        type: "PAYOUT",
        idempotencyKey: `payout:${id}`,
        description: `پرداخت سهم آرایشگر: ${reference.trim()}`,
        entries: [
          { wallet: { type: "STYLIST", ownerId: s.stylistId }, amount: -net },
          { wallet: { type: "PAYOUT_CLEARING" }, amount: net },
        ],
        createdById: actor.id,
      });
    await tx.settlement.update({ where: { id }, data: { status: "PAID", payoutReference: reference.trim().slice(0, 100), paidAt: new Date() } });
    await notify(tx, { userId: s.stylistId, type: "settlement.paid", title: "سهم شما پرداخت شد", body: `مبلغ: ${formatMoney(net)}`, link: "/stylist/wallet" });
    return true;
  });
  if (changed) await audit({ action: "finance.settlement_paid", actorId: actor.id, targetType: "Settlement", targetId: id, ip: actor.ip, meta: { reference } });
}

// ---- Refunds (admin only; never twice) ----

export type RefundDestination = "WALLET" | "EXTERNAL";

/** Booking: PAID -> REFUND_PENDING. Blocked once a settlement exists (owner rule needed for that case). */
export async function startBookingRefund(bookingId: string, reason: string, actor: Actor) {
  adminOnly(actor);
  if (reason.trim().length < 3) throw new FinanceError("دلیل بازپرداخت را وارد کنید.");
  if (await db.settlement.findUnique({ where: { bookingId }, select: { id: true } })) throw new FinanceError("برای این نوبت تسویه آرایشگر ثبت شده است؛ بازپرداخت آن نیاز به تصمیم مدیر و اصلاحیه دستی دارد.");
  const r = await db.booking.updateMany({ where: { id: bookingId, paymentStatus: "PAID" }, data: { paymentStatus: "REFUND_PENDING" } });
  if (!r.count) throw new FinanceError("فقط رزرو پرداخت‌شده قابل بازپرداخت است.");
  await db.bookingStatusHistory.create({ data: { bookingId, toStatus: (await db.booking.findUniqueOrThrow({ where: { id: bookingId } })).status, actorId: actor.id, reason: `شروع بازپرداخت: ${reason.trim()}` } });
  await audit({ action: "finance.refund_started", actorId: actor.id, targetType: "Booking", targetId: bookingId, ip: actor.ip, meta: { reason } });
}

/**
 * Completes a refund for an order or booking in REFUND_PENDING: one REFUND ledger transaction
 * (SALON_REVENUE -> customer wallet or REFUND_CLEARING for an external refund) and the final status,
 * all on the locked row. Idempotency key refund:<kind>:<id> makes a second refund impossible.
 */
export async function completeRefund(target: { kind: "order" | "booking"; id: string }, destination: RefundDestination, note: string, actor: Actor) {
  adminOnly(actor);
  const done = await financeTransaction(async (tx) => {
    let customerId: string;
    if (target.kind === "order") {
      const rows = await tx.$queryRaw<{ status: OrderStatusName; customerId: string; fulfillment: "PICKUP" | "DELIVERY" }[]>`SELECT status, customerId, fulfillment FROM \`Order\` WHERE id = ${target.id} FOR UPDATE`;
      const o = rows[0];
      if (!o) throw new FinanceError("سفارش پیدا نشد.");
      if (o.status === "REFUNDED") return false;
      const check = checkOrderTransition(o.status, "REFUNDED", "ADMIN", { fulfillment: o.fulfillment, viaFinance: true });
      if (!check.ok) throw new FinanceError(check.error);
      customerId = o.customerId;
    } else {
      const rows = await tx.$queryRaw<{ paymentStatus: string; customerId: string }[]>`SELECT paymentStatus, customerId FROM Booking WHERE id = ${target.id} FOR UPDATE`;
      const b = rows[0];
      if (!b) throw new FinanceError("رزرو پیدا نشد.");
      if (b.paymentStatus === "REFUNDED") return false;
      if (b.paymentStatus !== "REFUND_PENDING") throw new FinanceError("ابتدا بازپرداخت را شروع کنید.");
      customerId = b.customerId;
    }
    const where = target.kind === "order" ? { orderId: target.id } : { bookingId: target.id };
    const amount = await paidIntoSalon(tx, where);
    if (amount > 0n)
      await postInTx(tx, {
        type: "REFUND",
        idempotencyKey: `refund:${target.kind}:${target.id}`,
        description: destination === "WALLET" ? "بازپرداخت به کیف پول مشتری" : `بازپرداخت خارج از سیستم: ${note.trim()}`,
        entries: [
          { wallet: { type: "SALON_REVENUE" }, amount: -amount },
          destination === "WALLET" ? { wallet: { type: "CUSTOMER", ownerId: customerId }, amount } : { wallet: { type: "REFUND_CLEARING" }, amount },
        ],
        createdById: actor.id,
        ...where,
      });
    await notify(tx, {
      userId: customerId,
      type: "refund.completed",
      title: "بازپرداخت انجام شد",
      body: destination === "WALLET" ? `مبلغ ${formatMoney(amount)} به کیف پول شما واریز شد.` : `مبلغ ${formatMoney(amount)} خارج از سایت بازپرداخت شد.`,
      link: destination === "WALLET" ? "/account/wallet" : target.kind === "order" ? `/account/orders/${target.id}` : `/account/bookings/${target.id}`,
    });
    if (target.kind === "order") {
      await tx.order.update({ where: { id: target.id }, data: { status: "REFUNDED" } });
      await tx.orderStatusHistory.create({ data: { orderId: target.id, fromStatus: "REFUND_PENDING", toStatus: "REFUNDED", actorId: actor.id, reason: note.trim().slice(0, 500) || null } });
    } else {
      await tx.booking.update({ where: { id: target.id }, data: { paymentStatus: "REFUNDED" } });
    }
    return true;
  });
  if (done) await audit({ action: "finance.refund_completed", actorId: actor.id, targetType: target.kind === "order" ? "Order" : "Booking", targetId: target.id, ip: actor.ip, meta: { destination, note } });
  return done;
}

// ---- Manual adjustments (SUPER_ADMIN, reason required) ----

/** Credits (+) or debits (-) a customer/stylist wallet against the ADJUSTMENTS wallet. `requestKey` makes form re-submits idempotent. */
export async function adjustWallet(input: { ownerId: string; walletType: "CUSTOMER" | "STYLIST"; amount: bigint; reason: string; requestKey: string }, actor: Actor) {
  adminOnly(actor);
  if (input.reason.trim().length < 5) throw new FinanceError("دلیل اصلاحیه را کامل بنویسید (حداقل ۵ کاراکتر).");
  if (input.amount === 0n) throw new FinanceError("مبلغ نمی‌تواند صفر باشد.");
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(input.requestKey)) throw new FinanceError("درخواست نامعتبر است.");
  const owner = await db.user.findFirst({ where: { id: input.ownerId, role: input.walletType }, select: { id: true } });
  if (!owner) throw new FinanceError("کاربر با این نقش پیدا نشد.");
  try {
    const r = await financeTransaction(
      (tx) =>
        postInTx(tx, {
          type: "ADJUSTMENT",
          idempotencyKey: `adjust:${input.requestKey}`,
          description: `اصلاحیه مدیر: ${input.reason.trim()}`,
          entries: [
            { wallet: { type: input.walletType, ownerId: input.ownerId }, amount: input.amount },
            { wallet: { type: "ADJUSTMENTS" }, amount: -input.amount },
          ],
          createdById: actor.id,
        })
    );
    if (r.created) await audit({ action: "finance.adjustment", actorId: actor.id, targetType: "Wallet", targetId: `${input.walletType}:${input.ownerId}`, ip: actor.ip, meta: { amount: input.amount.toString(), reason: input.reason } });
    return r;
  } catch (e) {
    if (e instanceof LedgerError) throw new FinanceError(e.message);
    throw e;
  }
}

/** Admin: reverse any non-reversal transaction once, with a reason. */
export async function reverseTransaction(transactionId: string, reason: string, actor: Actor) {
  adminOnly(actor);
  if (reason.trim().length < 5) throw new FinanceError("دلیل برگشت را کامل بنویسید.");
  try {
    const r = await financeTransaction((tx) => reverseInTx(tx, transactionId, reason.trim(), actor.id));
    if (r.created) await audit({ action: "finance.adjustment", actorId: actor.id, targetType: "LedgerTransaction", targetId: transactionId, ip: actor.ip, meta: { reversal: true, reason } });
    return r;
  } catch (e) {
    if (e instanceof LedgerError) throw new FinanceError(e.message);
    throw e;
  }
}
