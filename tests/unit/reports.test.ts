import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { post } from "@/lib/finance/ledger";
import * as rep from "@/lib/reports/service";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function mk(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", over: { name?: string; createdAt?: Date } = {}) {
  return db.user.create({ data: { name: over.name ?? `${role} ${++seq}`, phone: `0919${String(2000000 + ++seq)}`, passwordHash: await hashPassword("a-long-password"), role, ...(over.createdAt ? { createdAt: over.createdAt } : {}) } });
}
const booking = (customerId: string, stylistId: string, startsAt: Date, status: string, itemName = "کوتاهی") =>
  db.booking.create({ data: { customerId, stylistId, itemName, startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000), durationMin: 60, priceRials: 1000n, status: status as never } });

// Tehran is UTC+03:30: 2026-10-29 23:59 Tehran = 20:29Z, 2026-10-30 00:00 Tehran = 20:30Z.
const DAY = { from: "2026-10-29", to: "2026-10-29" };
const inside = new Date("2026-10-29T20:29:00Z");
const nextDay = new Date("2026-10-29T20:30:00Z");
const dayStart = new Date("2026-10-28T20:30:00Z"); // 2026-10-29 00:00 Tehran

describe("date range (Asia/Tehran)", () => {
  it("maps Tehran days to UTC bounds, defaults to 30 days, swaps and caps", () => {
    const r = rep.resolveRange(DAY);
    expect(r.gte.toISOString()).toBe("2026-10-28T20:30:00.000Z");
    expect(r.lt.toISOString()).toBe("2026-10-29T20:30:00.000Z");
    expect(r.days).toBe(1);
    const d = rep.resolveRange({}, new Date("2026-10-30T21:00:00Z")); // already 10-31 in Tehran
    expect(d).toMatchObject({ from: "2026-10-02", to: "2026-10-31", days: 30 });
    expect(rep.resolveRange({ from: "2026-10-31", to: "2026-10-01" })).toMatchObject({ from: "2026-10-01", to: "2026-10-31" });
    expect(rep.resolveRange({ from: "2020-01-01", to: "2026-10-31" }).days).toBe(rep.MAX_RANGE_DAYS);
    expect(rep.reportQuerySchema.parse({ from: "2026-02-30", to: "x", page: "-3" })).toEqual({ from: undefined, to: undefined, page: 1 });
  });
});

describe("report calculations", () => {
  it("bookings: by status/stylist/service with the midnight boundary", async () => {
    const c = await mk("CUSTOMER");
    const s1 = await mk("STYLIST", { name: "آرایشگر الف" });
    const s2 = await mk("STYLIST", { name: "آرایشگر ب" });
    await booking(c.id, s1.id, dayStart, "COMPLETED", "رنگ");
    await booking(c.id, s1.id, inside, "CANCELLED", "رنگ");
    await booking(c.id, s2.id, inside, "NO_SHOW");
    await booking(c.id, s2.id, nextDay, "COMPLETED"); // next Tehran day → excluded
    await booking(c.id, s2.id, new Date(dayStart.getTime() - 1), "COMPLETED"); // previous day → excluded
    const b = await rep.bookingReport(rep.resolveRange(DAY));
    expect(b.total).toBe(3);
    expect(b.outcome).toEqual({ completed: 1, cancelled: 1, noShow: 1, rejected: 0 });
    expect(b.byStylist).toEqual([
      { id: s1.id, name: "آرایشگر الف", total: 2, completed: 1, cancelled: 1, noShow: 0 },
      { id: s2.id, name: "آرایشگر ب", total: 1, completed: 0, cancelled: 0, noShow: 1 },
    ]);
    expect(b.byService).toEqual([
      { name: "رنگ", total: 2, completed: 1 },
      { name: "کوتاهی", total: 1, completed: 0 },
    ]);
  });

  it("revenue: VERIFIED payments only, minus refunds; manual payments shown apart", async () => {
    const c = await mk("CUSTOMER");
    const pay = (status: string, amount: bigint, verifiedAt: Date | null) =>
      db.payment.create({ data: { provider: "fake", purpose: "ORDER", customerId: c.id, amountRials: amount, status: status as never, verifiedAt } });
    await pay("VERIFIED", 1_000_000n, inside);
    await pay("VERIFIED", 400_000n, dayStart);
    await pay("FAILED", 9_000_000n, null);
    await pay("PENDING", 9_000_000n, null);
    await pay("VERIFIED", 7_000_000n, nextDay); // outside
    const r = rep.resolveRange(DAY);
    // A refund (salon revenue → customer wallet) and a manual cash payment inside the range.
    await post({ type: "MANUAL_PAYMENT", idempotencyKey: "mp-1", description: "نقدی", entries: [{ wallet: { type: "CASH_CLEARING" }, amount: -500_000n }, { wallet: { type: "SALON_REVENUE" }, amount: 500_000n }] });
    await post({ type: "REFUND", idempotencyKey: "rf-1", description: "بازپرداخت", entries: [{ wallet: { type: "SALON_REVENUE" }, amount: -300_000n }, { wallet: { type: "CUSTOMER", ownerId: c.id }, amount: 300_000n }] });
    await db.ledgerTransaction.updateMany({ data: { createdAt: inside } });
    const v = await rep.revenueReport(r);
    expect(v).toMatchObject({ gross: 1_400_000n, verifiedCount: 2, refunds: 300_000n, refundCount: 1, net: 1_100_000n, manual: 500_000n, manualCount: 1 });
    // The refund on the next Tehran day is not in this range.
    await db.ledgerTransaction.updateMany({ where: { type: "REFUND" }, data: { createdAt: nextDay } });
    expect((await rep.revenueReport(r)).refunds).toBe(0n);
    // Wallet liability = customer wallets.
    const l = await rep.liabilityReport();
    expect(l.customerWallets).toEqual({ count: 1, total: 300_000n });
  });

  it("outstanding settlements per stylist", async () => {
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST", { name: "آرایشگر پ" });
    for (const [i, status] of (["PENDING", "PENDING", "PAID"] as const).entries()) {
      const b = await booking(c.id, s.id, new Date(inside.getTime() - i * 3_600_000), "COMPLETED");
      await db.settlement.create({ data: { bookingId: b.id, stylistId: s.id, grossRials: 1000n, salonCommissionPercent: 30, commissionRials: 300n, netRials: 700n, status } });
    }
    const l = await rep.liabilityReport();
    expect(l.pendingSettlements).toEqual({ count: 2, total: 1400n });
    expect(l.pendingByStylist).toEqual([{ id: s.id, name: "آرایشگر پ", count: 2, total: 1400n }]);
  });

  it("shop: orders by status; top products from sold orders only", async () => {
    const c = await mk("CUSTOMER");
    const p1 = await db.product.create({ data: { name: "شامپو", slug: "p-a", priceRials: 100n, stock: 50 } });
    const p2 = await db.product.create({ data: { name: "ماسک", slug: "p-b", priceRials: 200n, stock: 50 } });
    const order = (status: string, items: [string, number, bigint][]) =>
      db.order.create({
        data: {
          customerId: c.id, status: status as never, fulfillment: "PICKUP", contactPhone: "09120000000", subtotalRials: 0n, totalRials: items.reduce((s, [, q, p]) => s + BigInt(q) * p, 0n), createdAt: inside,
          items: { create: items.map(([productId, quantity, unit]) => ({ productId, name: "snap", unitPriceRials: unit, quantity, lineTotalRials: BigInt(quantity) * unit })) },
        },
      });
    await order("PAID", [[p1.id, 2, 100n], [p2.id, 1, 200n]]);
    await order("DELIVERED", [[p2.id, 3, 200n]]);
    await order("CANCELLED", [[p1.id, 10, 100n]]); // not sold
    const sh = await rep.shopReport(rep.resolveRange(DAY));
    expect(sh.orders).toBe(3);
    expect(sh.soldOrders).toBe(2);
    expect(sh.soldTotal).toBe(1000n);
    expect(sh.topProducts).toEqual([
      { id: p2.id, name: "ماسک", quantity: 4, total: 800n },
      { id: p1.id, name: "شامپو", quantity: 2, total: 200n },
    ]);
  });

  it("tickets by status and age of open tickets; registrations per Tehran day", async () => {
    const now = new Date("2026-10-31T12:00:00Z");
    const c = await mk("CUSTOMER", { createdAt: inside });
    await mk("CUSTOMER", { createdAt: nextDay });
    await mk("STYLIST", { createdAt: dayStart });
    const t = (status: string, ageDays: number) => db.ticket.create({ data: { subject: "s", description: "d", customerId: c.id, status: status as never, createdAt: new Date(now.getTime() - ageDays * 86_400_000) } });
    await t("OPEN", 0.5);
    await t("AWAITING_STAFF", 2);
    await t("AWAITING_CUSTOMER", 5);
    await t("OPEN", 10);
    await t("CLOSED", 10); // not open
    const tk = await rep.ticketReport(rep.resolveRange({ from: "2026-10-01", to: "2026-10-31" }), now);
    expect(tk.created).toBe(5);
    expect(tk.openAge).toEqual({ under1d: 1, d1to3: 1, d3to7: 1, over7d: 1, total: 4 });

    const reg = await rep.registrationReport(rep.resolveRange({ from: "2026-10-29", to: "2026-10-30" }));
    expect(reg.weekly).toBe(false);
    expect(reg.series).toEqual([
      { date: "2026-10-29", customers: 1, staff: 1, total: 2 },
      { date: "2026-10-30", customers: 1, staff: 0, total: 1 },
    ]);
    expect((await rep.registrationReport(rep.resolveRange({ from: "2026-01-01", to: "2026-10-31" }))).weekly).toBe(true);
  });

  it("CSV neutralises spreadsheet formulas and covers every section", async () => {
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST", { name: "=HYPERLINK(\"x\")" });
    await booking(c.id, s.id, inside, "COMPLETED", "+cmd");
    const csv = await rep.reportCsv({ ...DAY, page: 1 });
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`"'+cmd"`);
    for (const section of ["bookings_by_status", "bookings_by_stylist", "bookings_by_service", "revenue", "liability", "open_tickets_age"]) expect(csv).toContain(`"${section}"`);
  });
});
