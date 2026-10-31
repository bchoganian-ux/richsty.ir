import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { addDays, fromTehran, isDateString, tehranDate, TEHRAN_OFFSET_MIN } from "@/lib/booking/time";

// Admin reports. Every number is one aggregated query (groupBy / aggregate / one raw GROUP BY), never a
// per-row loop. Date ranges are Tehran calendar days: [from 00:00, to+1 00:00) Asia/Tehran, stored UTC.

export const MAX_RANGE_DAYS = 366;
export const SERVICE_PAGE_SIZE = 20;

const day = z.string().refine(isDateString).optional().catch(undefined);
export const reportQuerySchema = z.object({ from: day, to: day, page: z.coerce.number().int().min(1).max(1000).catch(1) });
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export type Range = { from: string; to: string; gte: Date; lt: Date; days: number };

/** Resolves the range (default: last 30 Tehran days incl. today); swaps reversed dates; caps the length. */
export function resolveRange(q: { from?: string; to?: string }, now = new Date()): Range {
  let to = q.to ?? tehranDate(now);
  let from = q.from ?? addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) from = addDays(to, -(MAX_RANGE_DAYS - 1));
  return { from, to, gte: fromTehran(from, 0), lt: fromTehran(addDays(to, 1), 0), days: daysBetween(from, to) + 1 };
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export const BOOKING_STATUSES = ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED", "IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION", "COMPLETED", "CANCELLED", "NO_SHOW", "REJECTED"] as const;
/** Orders that count as sold (money received and not refunded/cancelled). */
export const SOLD_ORDER_STATUSES = ["PAID", "PROCESSING", "SHIPPED", "READY_FOR_PICKUP", "DELIVERED"] as const;
const OPEN_TICKET = ["OPEN", "AWAITING_CUSTOMER", "AWAITING_STAFF"] as const;

type Counted = { key: string; count: number };
const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** Bookings whose appointment (startsAt) falls in the range. */
export async function bookingReport(r: Range, page = 1) {
  const where = { startsAt: { gte: r.gte, lt: r.lt } };
  const [byStatus, byStylistStatus, byService, serviceCount] = await Promise.all([
    db.booking.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.booking.groupBy({ by: ["stylistId", "status"], where, _count: { _all: true } }),
    db.booking.groupBy({ by: ["itemName"], where, _count: { _all: true }, orderBy: [{ _count: { itemName: "desc" } }, { itemName: "asc" }], skip: (page - 1) * SERVICE_PAGE_SIZE, take: SERVICE_PAGE_SIZE }),
    db.booking.groupBy({ by: ["itemName"], where }).then((g) => g.length),
  ]);
  const status: Record<string, number> = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0]));
  for (const g of byStatus) status[g.status] = g._count._all;
  const total = byStatus.reduce((s, g) => s + g._count._all, 0);

  const stylists = new Map<string, { total: number; completed: number; cancelled: number; noShow: number }>();
  for (const g of byStylistStatus) {
    const s = stylists.get(g.stylistId) ?? { total: 0, completed: 0, cancelled: 0, noShow: 0 };
    s.total += g._count._all;
    if (g.status === "COMPLETED") s.completed += g._count._all;
    if (g.status === "CANCELLED") s.cancelled += g._count._all;
    if (g.status === "NO_SHOW") s.noShow += g._count._all;
    stylists.set(g.stylistId, s);
  }
  const names = new Map((await db.user.findMany({ where: { id: { in: [...stylists.keys()] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const byStylist = [...stylists].map(([id, s]) => ({ id, name: names.get(id) ?? "—", ...s })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "fa"));

  // Completed per service for the current page only (one more grouped query).
  const pageNames = byService.map((g) => g.itemName);
  const doneByService = pageNames.length
    ? await db.booking.groupBy({ by: ["itemName"], where: { ...where, itemName: { in: pageNames }, status: "COMPLETED" }, _count: { _all: true } })
    : [];
  const done = new Map(doneByService.map((g) => [g.itemName, g._count._all]));
  return {
    total,
    status,
    outcome: { completed: status.COMPLETED, cancelled: status.CANCELLED, noShow: status.NO_SHOW, rejected: status.REJECTED },
    byStylist,
    byService: byService.map((g) => ({ name: g.itemName, total: g._count._all, completed: done.get(g.itemName) ?? 0 })),
    servicePages: Math.max(1, Math.ceil(serviceCount / SERVICE_PAGE_SIZE)),
  };
}

/**
 * Revenue = online payments with status VERIFIED whose verifiedAt is in the range (gross);
 * refunds = REFUND ledger transactions in the range (amount taken out of salon revenue); net = gross − refunds.
 * Payments recorded manually by an admin (cash/card at the salon) are shown separately and NOT in gross/net.
 */
export async function revenueReport(r: Range) {
  const [verified, refunds, manual] = await Promise.all([
    db.payment.aggregate({ where: { status: "VERIFIED", verifiedAt: { gte: r.gte, lt: r.lt } }, _sum: { amountRials: true }, _count: { _all: true } }),
    db.ledgerEntry.aggregate({ where: { wallet: { type: "SALON_REVENUE" }, transaction: { type: "REFUND", createdAt: { gte: r.gte, lt: r.lt } } }, _sum: { amount: true }, _count: { _all: true } }),
    db.ledgerEntry.aggregate({ where: { wallet: { type: "SALON_REVENUE" }, transaction: { type: "MANUAL_PAYMENT", createdAt: { gte: r.gte, lt: r.lt } } }, _sum: { amount: true }, _count: { _all: true } }),
  ]);
  const gross = verified._sum.amountRials ?? 0n;
  const refunded = -(refunds._sum.amount ?? 0n); // salon-revenue side of a refund is negative
  return {
    gross,
    verifiedCount: verified._count._all,
    refunds: refunded,
    refundCount: refunds._count._all,
    net: gross - refunded,
    manual: manual._sum.amount ?? 0n,
    manualCount: manual._count._all,
  };
}

/** Current (not date-ranged) balances: PENDING settlements and money held in wallets. */
export async function liabilityReport() {
  const [pending, byStylist, customer, stylist] = await Promise.all([
    db.settlement.aggregate({ where: { status: "PENDING" }, _sum: { netRials: true }, _count: { _all: true } }),
    db.settlement.groupBy({ by: ["stylistId"], where: { status: "PENDING" }, _sum: { netRials: true }, _count: { _all: true }, orderBy: { _sum: { netRials: "desc" } }, take: 50 }),
    db.wallet.aggregate({ where: { type: "CUSTOMER" }, _sum: { cachedBalance: true }, _count: { _all: true } }),
    db.wallet.aggregate({ where: { type: "STYLIST" }, _sum: { cachedBalance: true }, _count: { _all: true } }),
  ]);
  const names = new Map((await db.user.findMany({ where: { id: { in: byStylist.map((g) => g.stylistId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return {
    pendingSettlements: { count: pending._count._all, total: pending._sum.netRials ?? 0n },
    pendingByStylist: byStylist.map((g) => ({ id: g.stylistId, name: names.get(g.stylistId) ?? "—", count: g._count._all, total: g._sum.netRials ?? 0n })),
    customerWallets: { count: customer._count._all, total: customer._sum.cachedBalance ?? 0n },
    stylistWallets: { count: stylist._count._all, total: stylist._sum.cachedBalance ?? 0n },
  };
}

/** Orders placed (createdAt) in the range; top products from SOLD orders only. */
export async function shopReport(r: Range) {
  const where = { createdAt: { gte: r.gte, lt: r.lt } };
  const [byStatus, top] = await Promise.all([
    db.order.groupBy({ by: ["status"], where, _count: { _all: true }, _sum: { totalRials: true } }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { ...where, status: { in: [...SOLD_ORDER_STATUSES] } } },
      _sum: { quantity: true, lineTotalRials: true },
      orderBy: [{ _sum: { quantity: "desc" } }, { productId: "asc" }],
      take: 10,
    }),
  ]);
  const names = new Map((await db.product.findMany({ where: { id: { in: top.map((t) => t.productId) } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]));
  const sold = byStatus.filter((g) => (SOLD_ORDER_STATUSES as readonly string[]).includes(g.status));
  return {
    byStatus: byStatus.map((g) => ({ key: g.status, count: g._count._all, total: g._sum.totalRials ?? 0n })).sort((a, b) => b.count - a.count),
    orders: byStatus.reduce((s, g) => s + g._count._all, 0),
    soldOrders: sold.reduce((s, g) => s + g._count._all, 0),
    soldTotal: sold.reduce((s, g) => s + (g._sum.totalRials ?? 0n), 0n),
    topProducts: top.map((t) => ({ id: t.productId, name: names.get(t.productId) ?? "—", quantity: n(t._sum.quantity), total: t._sum.lineTotalRials ?? 0n })),
  };
}

/** Tickets created in the range by status; age buckets of tickets that are open NOW (by creation time). */
export async function ticketReport(r: Range, now = new Date()) {
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000);
  const open = { status: { in: [...OPEN_TICKET] } };
  const [byStatus, a1, a3, a7, aAll] = await Promise.all([
    db.ticket.groupBy({ by: ["status"], where: { createdAt: { gte: r.gte, lt: r.lt } }, _count: { _all: true } }),
    db.ticket.count({ where: { ...open, createdAt: { gte: ago(1) } } }),
    db.ticket.count({ where: { ...open, createdAt: { gte: ago(3) } } }),
    db.ticket.count({ where: { ...open, createdAt: { gte: ago(7) } } }),
    db.ticket.count({ where: open }),
  ]);
  return {
    byStatus: byStatus.map((g) => ({ key: g.status, count: g._count._all })).sort((a, b) => b.count - a.count) as Counted[],
    created: byStatus.reduce((s, g) => s + g._count._all, 0),
    openAge: { under1d: a1, d1to3: a3 - a1, d3to7: a7 - a3, over7d: aAll - a7, total: aAll },
  };
}

/** Accounts created per Tehran day (per week when the range is longer than 92 days), split by role. */
export async function registrationReport(r: Range) {
  const rows = await db.$queryRaw<{ d: string; role: string; c: bigint }[]>`
    SELECT DATE_FORMAT(DATE_ADD(createdAt, INTERVAL ${TEHRAN_OFFSET_MIN} MINUTE), '%Y-%m-%d') AS d, role, COUNT(*) AS c
    FROM User WHERE createdAt >= ${r.gte} AND createdAt < ${r.lt}
    GROUP BY d, role ORDER BY d`;
  const weekly = r.days > 92;
  const bucket = (d: string) => (weekly ? addDays(r.from, Math.floor(daysBetween(r.from, d) / 7) * 7) : d);
  const map = new Map<string, { date: string; customers: number; staff: number; total: number }>();
  for (const x of rows) {
    const k = bucket(x.d);
    const b = map.get(k) ?? { date: k, customers: 0, staff: 0, total: 0 };
    const c = n(x.c);
    if (x.role === "CUSTOMER") b.customers += c;
    else b.staff += c;
    b.total += c;
    map.set(k, b);
  }
  const series = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { weekly, series, total: series.reduce((s, b) => s + b.total, 0), customers: series.reduce((s, b) => s + b.customers, 0) };
}

export async function fullReport(q: ReportQuery, now = new Date()) {
  const range = resolveRange(q, now);
  const [bookings, revenue, liability, shop, tickets, registrations] = await Promise.all([
    bookingReport(range, q.page),
    revenueReport(range),
    liabilityReport(),
    shopReport(range),
    ticketReport(range, now),
    registrationReport(range),
  ]);
  return { range, bookings, revenue, liability, shop, tickets, registrations };
}

const csvCell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // neutralise spreadsheet formulas
  return `"${safe.replace(/"/g, '""')}"`;
};

/** One CSV with every section (section, item, count, amount_rials). Services: all, not only the current page. */
export async function reportCsv(q: ReportQuery, now = new Date()) {
  const range = resolveRange(q, now);
  const [r, services] = await Promise.all([
    fullReport({ ...q, page: 1 }, now),
    db.booking.groupBy({ by: ["itemName"], where: { startsAt: { gte: range.gte, lt: range.lt } }, _count: { _all: true }, orderBy: { _count: { itemName: "desc" } }, take: 5000 }),
  ]);
  const rows: (string | number | bigint)[][] = [["section", "item", "count", "amount_rials"]];
  rows.push(["range", `${range.from}..${range.to} (Asia/Tehran)`, range.days, ""]);
  for (const [k, v] of Object.entries(r.bookings.status)) rows.push(["bookings_by_status", k, v, ""]);
  for (const s of r.bookings.byStylist) rows.push(["bookings_by_stylist", s.name, s.total, ""], ["bookings_completed_by_stylist", s.name, s.completed, ""]);
  for (const s of services) rows.push(["bookings_by_service", s.itemName, s._count._all, ""]);
  rows.push(["revenue", "gross_verified_payments", r.revenue.verifiedCount, r.revenue.gross]);
  rows.push(["revenue", "refunds", r.revenue.refundCount, r.revenue.refunds]);
  rows.push(["revenue", "net", "", r.revenue.net]);
  rows.push(["revenue", "manual_payments_not_in_net", r.revenue.manualCount, r.revenue.manual]);
  rows.push(["liability", "pending_settlements", r.liability.pendingSettlements.count, r.liability.pendingSettlements.total]);
  rows.push(["liability", "customer_wallets", r.liability.customerWallets.count, r.liability.customerWallets.total]);
  rows.push(["liability", "stylist_wallets", r.liability.stylistWallets.count, r.liability.stylistWallets.total]);
  for (const s of r.shop.byStatus) rows.push(["orders_by_status", s.key, s.count, s.total]);
  for (const p of r.shop.topProducts) rows.push(["top_products", p.name, p.quantity, p.total]);
  for (const t of r.tickets.byStatus) rows.push(["tickets_by_status", t.key, t.count, ""]);
  for (const [k, v] of Object.entries(r.tickets.openAge)) rows.push(["open_tickets_age", k, v, ""]);
  for (const b of r.registrations.series) rows.push([r.registrations.weekly ? "registrations_by_week" : "registrations_by_day", b.date, b.total, ""]);
  return "﻿" + rows.map((row) => row.map((v) => csvCell(String(v))).join(",")).join("\r\n") + "\r\n";
}
