import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, fromTehran } from "@/lib/booking/time";
import { toAsciiDigits } from "@/lib/validation";
import { walletKey } from "./ledger";
import { reconcile } from "./reconcile";

// Read side of finance. User-facing queries take the signed-in user's id and return only their data.

export const LEDGER_TYPES = ["PAYMENT", "MANUAL_PAYMENT", "SETTLEMENT", "SUBSCRIPTION_PAYMENT", "PAYOUT", "REFUND", "ADJUSTMENT", "REVERSAL"] as const;
export const LEDGER_TYPE_LABELS: Record<(typeof LEDGER_TYPES)[number], string> = {
  PAYMENT: "پرداخت آنلاین",
  MANUAL_PAYMENT: "پرداخت دستی",
  SETTLEMENT: "تسویه آرایشگر",
  SUBSCRIPTION_PAYMENT: "پرداخت اشتراک سالن",
  PAYOUT: "پرداخت به آرایشگر",
  REFUND: "بازپرداخت",
  ADJUSTMENT: "اصلاحیه مدیر",
  REVERSAL: "برگشت تراکنش",
};
export const WALLET_LABELS: Record<string, string> = {
  CUSTOMER: "کیف پول مشتری",
  STYLIST: "کیف پول آرایشگر",
  SALON_OWNER: "کیف پول مدیر سالن",
  SALON_REVENUE: "درآمد سالن",
  PLATFORM_REVENUE: "درآمد پلتفرم",
  GATEWAY_CLEARING: "تسویه درگاه",
  CASH_CLEARING: "دریافت حضوری",
  PAYOUT_CLEARING: "پرداخت به آرایشگرها",
  REFUND_CLEARING: "بازپرداخت خارج از سیستم",
  ADJUSTMENTS: "اصلاحیه‌ها",
};

/** The user's own wallet (customer or stylist) and its latest entries. */
export async function myWallet(userId: string, type: "CUSTOMER" | "STYLIST") {
  const w = await db.wallet.findUnique({ where: { key: walletKey({ type, ownerId: userId }) } });
  if (!w) return { balance: 0n, entries: [] };
  const entries = await db.ledgerEntry.findMany({
    where: { walletId: w.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, amount: true, createdAt: true, transaction: { select: { type: true, description: true } } },
  });
  return { balance: w.cachedBalance, entries };
}

export async function myPayments(customerId: string) {
  return db.payment.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, purpose: true, orderId: true, bookingId: true, amountRials: true, status: true, refId: true, createdAt: true },
  });
}

export async function mySettlements(stylistId: string) {
  return db.settlement.findMany({
    where: { stylistId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, grossRials: true, commissionRials: true, netRials: true, salonCommissionPercent: true, status: true, payoutReference: true, paidAt: true, createdAt: true, booking: { select: { itemName: true, startsAt: true } } },
  });
}

export async function financeOverview() {
  const [wallets, result, pendingSettlements, pendingRefunds] = await Promise.all([
    db.wallet.groupBy({ by: ["type"], _sum: { cachedBalance: true }, _count: { _all: true } }),
    reconcile(db),
    db.settlement.aggregate({ where: { status: "PENDING" }, _sum: { netRials: true }, _count: { _all: true } }),
    Promise.all([db.order.count({ where: { status: "REFUND_PENDING" } }), db.booking.count({ where: { paymentStatus: "REFUND_PENDING" } })]),
  ]);
  return {
    wallets: wallets.map((w) => ({ type: w.type, count: w._count._all, total: w._sum.cachedBalance ?? 0n })),
    reconcile: result,
    pendingSettlements: { count: pendingSettlements._count._all, total: pendingSettlements._sum.netRials ?? 0n },
    pendingRefunds: pendingRefunds[0] + pendingRefunds[1],
  };
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
export const ledgerQuerySchema = z.object({
  type: z.enum(LEDGER_TYPES).optional().catch(undefined),
  q: z.string().trim().max(60).catch(""),
  from: date,
  to: date,
  page: z.coerce.number().int().min(1).max(100000).catch(1),
});
export type LedgerQuery = z.infer<typeof ledgerQuerySchema>;
export const LEDGER_PAGE_SIZE = 50;

/** q matches wallet key/type, an owner's phone or name, a transaction description or idempotency key. */
function ledgerWhere(q: LedgerQuery): Prisma.LedgerTransactionWhereInput {
  const where: Prisma.LedgerTransactionWhereInput = {};
  if (q.type) where.type = q.type;
  if (q.from || q.to) where.createdAt = { ...(q.from ? { gte: fromTehran(q.from, 0) } : {}), ...(q.to ? { lt: fromTehran(addDays(q.to, 1), 0) } : {}) };
  if (q.q) {
    const digits = toAsciiDigits(q.q).replace(/\D/g, "");
    where.OR = [
      { description: { contains: q.q } },
      { idempotencyKey: { contains: q.q } },
      { entries: { some: { wallet: { key: { contains: q.q } } } } },
      { entries: { some: { wallet: { owner: { name: { contains: q.q } } } } } },
      ...(digits.length >= 4 ? [{ entries: { some: { wallet: { owner: { phone: { contains: digits } } } } } }] : []),
    ];
  }
  return where;
}

const ledgerSelect = {
  id: true,
  type: true,
  idempotencyKey: true,
  description: true,
  createdAt: true,
  orderId: true,
  bookingId: true,
  paymentId: true,
  reversesId: true,
  createdBy: { select: { name: true } },
  entries: { select: { amount: true, wallet: { select: { key: true, type: true, owner: { select: { name: true } } } } } },
} satisfies Prisma.LedgerTransactionSelect;

export async function listLedger(q: LedgerQuery) {
  const where = ledgerWhere(q);
  const [total, rows] = await Promise.all([
    db.ledgerTransaction.count({ where }),
    db.ledgerTransaction.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * LEDGER_PAGE_SIZE, take: LEDGER_PAGE_SIZE, select: ledgerSelect }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / LEDGER_PAGE_SIZE)) };
}

const csvCell = (v: string) => {
  // Quote, double inner quotes, and neutralise spreadsheet formulas (=,+,-,@ at the start).
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** CSV of the filtered ledger (one row per entry), max 20,000 entries. Amounts in Rials. */
export async function ledgerCsv(q: LedgerQuery) {
  const rows = await db.ledgerTransaction.findMany({ where: ledgerWhere(q), orderBy: { createdAt: "asc" }, take: 10_000, select: ledgerSelect });
  const lines = [["created_at_utc", "transaction_id", "type", "idempotency_key", "description", "wallet", "owner", "amount_rials"].join(",")];
  for (const t of rows)
    for (const e of t.entries)
      lines.push([t.createdAt.toISOString(), t.id, t.type, t.idempotencyKey, t.description, e.wallet.key, e.wallet.owner?.name ?? "", e.amount.toString()].map((v) => csvCell(String(v))).join(","));
  return "﻿" + lines.slice(0, 20_001).join("\r\n") + "\r\n";
}

export const PAYMENTS_PAGE_SIZE = 50;
export async function listPayments(status: string | undefined, page: number) {
  const where = status && ["INITIATED", "PENDING", "VERIFIED", "FAILED", "CANCELLED"].includes(status) ? { status: status as "VERIFIED" } : {};
  const [total, rows] = await Promise.all([
    db.payment.count({ where }),
    db.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAYMENTS_PAGE_SIZE,
      take: PAYMENTS_PAGE_SIZE,
      select: { id: true, provider: true, purpose: true, orderId: true, bookingId: true, amountRials: true, status: true, refId: true, failureReason: true, createdAt: true, customer: { select: { name: true } } },
    }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / PAYMENTS_PAGE_SIZE)) };
}

export async function listSettlements(status: "PENDING" | "PAID" | undefined) {
  return db.settlement.findMany({
    where: status ? { status } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, grossRials: true, commissionRials: true, netRials: true, salonCommissionPercent: true, status: true, payoutReference: true, paidAt: true, createdAt: true, bookingId: true, stylist: { select: { name: true } }, booking: { select: { itemName: true } } },
  });
}

export async function listRefunds() {
  const [orders, bookings, done] = await Promise.all([
    db.order.findMany({ where: { status: "REFUND_PENDING" }, select: { id: true, totalRials: true, customer: { select: { name: true } }, updatedAt: true } }),
    db.booking.findMany({ where: { paymentStatus: "REFUND_PENDING" }, select: { id: true, priceRials: true, itemName: true, customer: { select: { name: true } }, updatedAt: true } }),
    db.ledgerTransaction.findMany({ where: { type: "REFUND" }, orderBy: { createdAt: "desc" }, take: 100, select: ledgerSelect }),
  ]);
  return { orders, bookings, done };
}

export const listFinanceUsers = () =>
  db.user.findMany({ where: { role: { in: ["CUSTOMER", "STYLIST"] }, deletedAt: null }, orderBy: [{ role: "asc" }, { name: "asc" }], take: 500, select: { id: true, name: true, role: true } }) as Promise<{ id: string; name: string; role: "CUSTOMER" | "STYLIST" }[]>;

export const listStylistCommissions = () =>
  db.user.findMany({ where: { role: "STYLIST", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, commission: { select: { salonCommissionPercent: true } } } });
