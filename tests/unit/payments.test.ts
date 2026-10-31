import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.PAYMENT_PROVIDER = "fake";

let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sessionToken ? { value: sessionToken } : undefined), set() {}, delete() {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/auth/guard";
import { getGateway } from "@/lib/payments/gateway";
import { fakeMarkPaid } from "@/lib/payments/providers/fake";
import { handleCallback, PaymentError, startPayment } from "@/lib/payments/service";
import { recordManualBookingPayment, changeStatus } from "@/lib/booking/service";
import * as fin from "@/lib/finance/settlements";
import * as finActions from "@/lib/finance/actions";
import { myPayments, mySettlements, myWallet } from "@/lib/finance/queries";
import { walletBalance } from "@/lib/finance/ledger";
import { reconcile } from "@/lib/finance/reconcile";
import { GET as exportCsv } from "@/app/admin/finance/ledger/export/route";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  sessionToken = undefined;
  await resetDb();
});

let seq = 0;
async function mk(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER") {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0917${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null } as const;
}
async function order(customerId: string, total = 900000n) {
  return db.order.create({ data: { customerId, status: "PENDING_PAYMENT", fulfillment: "PICKUP", contactPhone: "09120000000", subtotalRials: total, totalRials: total, history: { create: { toStatus: "PENDING_PAYMENT" } } } });
}
async function booking(customerId: string, stylistId: string, status: "AWAITING_APPOINTMENT" | "COMPLETED" = "AWAITING_APPOINTMENT", price = 2000000n) {
  const start = new Date(Date.now() + 3 * 86400000);
  return db.booking.create({ data: { customerId, stylistId, itemName: "کوتاهی", startsAt: start, endsAt: new Date(start.getTime() + 3600000), durationMin: 60, priceRials: price, status } });
}
const authorityOf = async (paymentId: string) => (await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).authority!;
const ledgerFor = (where: object) => db.ledgerTransaction.count({ where });

describe("gateway selection", () => {
  it("fake gateway only outside production or on a *_test database; null when not configured", () => {
    expect(getGateway()?.name).toBe("fake");
    const saved = { p: process.env.PAYMENT_PROVIDER, n: process.env.NODE_ENV, d: process.env.DATABASE_URL };
    const env = process.env as Record<string, string | undefined>;
    env.NODE_ENV = "production";
    env.DATABASE_URL = "mysql://u:p@localhost:3306/richstyle";
    expect(getGateway()).toBeNull();
    env.DATABASE_URL = saved.d;
    env.PAYMENT_PROVIDER = "zarinpal"; // not implemented -> disabled, never a silent fallback
    expect(getGateway()).toBeNull();
    env.PAYMENT_PROVIDER = saved.p;
    env.NODE_ENV = saved.n;
  });
});

describe("online payments (fake gateway, server-side verification)", () => {
  it("happy path: one ledger transaction, order PAID; callback replays do nothing", async () => {
    const c = await mk("CUSTOMER");
    const o = await order(c.id);
    const { paymentId, redirectUrl } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    expect(redirectUrl).toMatch(/^\/payments\/fake\/FAKE-/);
    const authority = await authorityOf(paymentId);
    expect(await fakeMarkPaid(authority)).toBe(true);
    expect((await handleCallback({ authority, status: "OK" })).outcome).toBe("verified");
    for (let i = 0; i < 3; i++) expect((await handleCallback({ authority, status: "OK" })).outcome).toBe("already");
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "VERIFIED", refId: expect.any(String) });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PAID");
    expect(await ledgerFor({ paymentId, type: "PAYMENT" })).toBe(1);
    expect(await walletBalance({ type: "SALON_REVENUE" })).toBe(900000n);
    expect((await reconcile(db)).ok).toBe(true);
  });

  it("parallel duplicate callbacks verify once", async () => {
    const c = await mk("CUSTOMER");
    const o = await order(c.id);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    const authority = await authorityOf(paymentId);
    await fakeMarkPaid(authority);
    const r = await Promise.all(Array.from({ length: 6 }, () => handleCallback({ authority, status: "OK" })));
    expect(r.filter((x) => x.outcome === "verified")).toHaveLength(1);
    expect(await ledgerFor({ paymentId })).toBe(1);
    expect(await db.orderStatusHistory.count({ where: { orderId: o.id, toStatus: "PAID" } })).toBe(1);
  });

  it("a callback that says OK but was not paid at the provider fails (frontend is never trusted)", async () => {
    const c = await mk("CUSTOMER");
    const o = await order(c.id);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    expect((await handleCallback({ authority: await authorityOf(paymentId), status: "OK" })).outcome).toBe("failed");
    expect(await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({ status: "FAILED", failureReason: "not_paid" });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PENDING_PAYMENT");
    expect(await ledgerFor({})).toBe(0);
    expect(await db.auditLog.count({ where: { action: "payment.failed" } })).toBe(1);
  });

  it("amount mismatch at the provider -> FAILED + audit, nothing posted", async () => {
    const c = await mk("CUSTOMER");
    const o = await order(c.id);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    const authority = await authorityOf(paymentId);
    await fakeMarkPaid(authority);
    await db.fakeGatewayPayment.update({ where: { authority }, data: { amountRials: 1000n } });
    expect((await handleCallback({ authority, status: "OK" })).outcome).toBe("failed");
    expect((await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).failureReason).toBe("amount_mismatch");
    expect(await ledgerFor({})).toBe(0);
  });

  it("cancel, unknown authority, and a replay after failure change nothing", async () => {
    const c = await mk("CUSTOMER");
    const o = await order(c.id);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    const authority = await authorityOf(paymentId);
    expect((await handleCallback({ authority, status: "NOK" })).outcome).toBe("cancelled");
    await fakeMarkPaid(authority);
    expect((await handleCallback({ authority, status: "OK" })).outcome).toBe("cancelled"); // only PENDING payments are processed
    expect((await handleCallback({ authority: "FAKE-nope", status: "OK" })).outcome).toBe("unknown");
    expect(await ledgerFor({})).toBe(0);
  });

  it("only the owner can start a payment; amount comes from the DB; paid/cancelled targets cannot be paid", async () => {
    const c = await mk("CUSTOMER");
    const other = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const o = await order(c.id, 450000n);
    await expect(startPayment({ purpose: "ORDER", id: o.id }, other)).rejects.toThrow(PaymentError);
    await expect(startPayment({ purpose: "ORDER", id: o.id }, s)).rejects.toThrow(PaymentError);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    expect((await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).amountRials).toBe(450000n);
    await db.order.update({ where: { id: o.id }, data: { status: "CANCELLED" } });
    await expect(startPayment({ purpose: "ORDER", id: o.id }, c)).rejects.toThrow(/انتظار پرداخت/);
    await expect(startPayment({ purpose: "ORDER", id: o.id }, c, null)).rejects.toThrow(/فعال نیست/);
  });

  it("booking payment marks the booking PAID; manual payment needs a reason and posts once", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const b = await booking(c.id, s.id);
    const { paymentId } = await startPayment({ purpose: "BOOKING", id: b.id }, c);
    const authority = await authorityOf(paymentId);
    await fakeMarkPaid(authority);
    await handleCallback({ authority, status: "OK" });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).paymentStatus).toBe("PAID");
    await expect(startPayment({ purpose: "BOOKING", id: b.id }, c)).rejects.toThrow(PaymentError);

    const b2 = await booking(c.id, s.id);
    await expect(recordManualBookingPayment(b2.id, "", admin)).rejects.toThrow(/دلیل/);
    await expect(recordManualBookingPayment(b2.id, "نقدی", c)).rejects.toThrow();
    await Promise.all([recordManualBookingPayment(b2.id, "نقدی در سالن", admin), recordManualBookingPayment(b2.id, "نقدی در سالن", admin)]);
    expect(await ledgerFor({ bookingId: b2.id, type: "MANUAL_PAYMENT" })).toBe(1);
  });
});

describe("settlements (rules off by default)", () => {
  async function paidCompleted() {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const b = await booking(c.id, s.id, "COMPLETED", 1000001n);
    await recordManualBookingPayment(b.id, "نقدی", admin);
    return { admin, c, s, b };
  }

  it("no commission configured -> no settlement", async () => {
    const { b } = await paidCompleted();
    expect(await fin.settleBooking(b.id)).toBeNull();
    expect(await db.settlement.count()).toBe(0);
  });

  it("configured: integer split (commission rounded down), created once even with parallel calls", async () => {
    const { admin, s, b } = await paidCompleted();
    await fin.saveFinanceSettings({ salonCommissionPercent: 30, refundPolicyText: null, allowStylistWithdrawal: false }, admin);
    expect(fin.splitGross(1000001n, 30)).toEqual({ commission: 300000n, net: 700001n });
    await Promise.all(Array.from({ length: 5 }, () => fin.settleBooking(b.id)));
    const st = await db.settlement.findUniqueOrThrow({ where: { bookingId: b.id } });
    expect(st).toMatchObject({ grossRials: 1000001n, commissionRials: 300000n, netRials: 700001n, status: "PENDING" });
    expect(await ledgerFor({ type: "SETTLEMENT" })).toBe(1);
    expect(await walletBalance({ type: "STYLIST", ownerId: s.id })).toBe(700001n);
    // Per-stylist override wins.
    await fin.setStylistCommission(s.id, 50, admin);
    expect(await fin.commissionFor(s.id)).toBe(50);
    // Payout once.
    await Promise.all([fin.markSettlementPaid(st.id, "واریز ۱۲۳", admin), fin.markSettlementPaid(st.id, "واریز ۱۲۳", admin)]);
    expect(await ledgerFor({ type: "PAYOUT" })).toBe(1);
    expect(await walletBalance({ type: "STYLIST", ownerId: s.id })).toBe(0n);
    expect((await reconcile(db)).ok).toBe(true);
  });

  it("completing a paid booking through the state machine settles automatically when configured", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    await fin.saveFinanceSettings({ salonCommissionPercent: 40, refundPolicyText: null, allowStylistWithdrawal: false }, admin);
    const b = await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "x", startsAt: new Date(), endsAt: new Date(Date.now() + 3600000), durationMin: 60, priceRials: 500000n, status: "AWAITING_FINAL_CONFIRMATION" } });
    await recordManualBookingPayment(b.id, "کارت", admin);
    await changeStatus(b.id, "COMPLETED", { ...c });
    expect((await db.settlement.findUniqueOrThrow({ where: { bookingId: b.id } })).netRials).toBe(300000n);
  });
});

describe("refunds and adjustments", () => {
  it("booking refund: once under parallel requests; to wallet credits the customer", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const b = await booking(c.id, s.id);
    await recordManualBookingPayment(b.id, "نقدی", admin);
    await expect(fin.completeRefund({ kind: "booking", id: b.id }, "WALLET", "", admin)).rejects.toThrow(/شروع/);
    await fin.startBookingRefund(b.id, "لغو توسط مدیر", admin);
    const r = await Promise.all(Array.from({ length: 4 }, () => fin.completeRefund({ kind: "booking", id: b.id }, "WALLET", "", admin)));
    expect(r.filter(Boolean)).toHaveLength(1);
    expect(await ledgerFor({ type: "REFUND" })).toBe(1);
    expect(await walletBalance({ type: "CUSTOMER", ownerId: c.id })).toBe(2000000n);
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).paymentStatus).toBe("REFUNDED");
    await expect(fin.startBookingRefund(b.id, "دوباره", admin)).rejects.toThrow(fin.FinanceError);
  });

  it("refund is blocked once a settlement exists (owner rule needed)", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    await fin.saveFinanceSettings({ salonCommissionPercent: 20, refundPolicyText: null, allowStylistWithdrawal: false }, admin);
    const b = await booking(c.id, s.id, "COMPLETED");
    await recordManualBookingPayment(b.id, "نقدی", admin);
    await expect(fin.startBookingRefund(b.id, "مشکل", admin)).rejects.toThrow(/تسویه/);
  });

  it("adjustments: admin only, reason required, idempotent per request key, no negative customer balance", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    await expect(fin.adjustWallet({ ownerId: c.id, walletType: "CUSTOMER", amount: 100n, reason: "جبران تأخیر", requestKey: "req-00000001" }, c)).rejects.toThrow(fin.FinanceError);
    await expect(fin.adjustWallet({ ownerId: c.id, walletType: "CUSTOMER", amount: 100n, reason: "x", requestKey: "req-00000001" }, admin)).rejects.toThrow(/دلیل/);
    await Promise.all([1, 2, 3].map(() => fin.adjustWallet({ ownerId: c.id, walletType: "CUSTOMER", amount: 500n, reason: "جبران تأخیر", requestKey: "req-00000001" }, admin)));
    expect(await walletBalance({ type: "CUSTOMER", ownerId: c.id })).toBe(500n);
    await expect(fin.adjustWallet({ ownerId: c.id, walletType: "CUSTOMER", amount: -600n, reason: "کسر اشتباه", requestKey: "req-00000002" }, admin)).rejects.toThrow(/موجودی/);
    await expect(fin.adjustWallet({ ownerId: c.id, walletType: "STYLIST", amount: 5n, reason: "نقش اشتباه", requestKey: "req-00000003" }, admin)).rejects.toThrow(/نقش/);
    const t = await db.ledgerTransaction.findFirstOrThrow({ where: { type: "ADJUSTMENT" } });
    await fin.reverseTransaction(t.id, "ثبت اشتباه بود", admin);
    expect(await walletBalance({ type: "CUSTOMER", ownerId: c.id })).toBe(0n);
  });
});

describe("authorization and data isolation", () => {
  const fd = (e: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(e)) f.set(k, v);
    return f;
  };
  it("every finance action rejects guests, customers and stylists", async () => {
    const calls = [
      () => finActions.startBookingRefundAction(undefined, fd({ id: "x", reason: "abc" })),
      () => finActions.completeRefundAction(undefined, fd({ kind: "order", id: "x", destination: "WALLET" })),
      () => finActions.settleBookingAction(undefined, fd({ id: "x" })),
      () => finActions.markSettlementPaidAction(undefined, fd({ id: "x", reference: "r" })),
      () => finActions.adjustWalletAction(undefined, fd({ ownerId: "x", walletType: "CUSTOMER", amount: "1000", reason: "reason", requestKey: "req-12345678" })),
      () => finActions.reverseTransactionAction(undefined, fd({ id: "x", reason: "reason" })),
      () => finActions.saveFinanceSettingsAction(undefined, fd({ salonCommissionPercent: "10" })),
      () => finActions.setStylistCommissionAction(undefined, fd({ stylistId: "x", percent: "10" })),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow(ForbiddenError);
    for (const role of ["CUSTOMER", "STYLIST"] as const) {
      sessionToken = (await createSession((await mk(role)).id)).token;
      for (const call of calls) await expect(call()).rejects.toThrow(ForbiddenError);
    }
    expect(await db.financeSetting.count()).toBe(0);
    expect(await ledgerFor({})).toBe(0);
  });

  it("users only see their own wallet, payments and settlements", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c1 = await mk("CUSTOMER");
    const c2 = await mk("CUSTOMER");
    await fin.adjustWallet({ ownerId: c1.id, walletType: "CUSTOMER", amount: 700n, reason: "جبران تأخیر", requestKey: "req-iso-0001" }, admin);
    await startPayment({ purpose: "ORDER", id: (await order(c1.id)).id }, c1);
    expect((await myWallet(c2.id, "CUSTOMER")).balance).toBe(0n);
    expect((await myWallet(c2.id, "CUSTOMER")).entries).toEqual([]);
    expect(await myPayments(c2.id)).toEqual([]);
    expect((await myWallet(c1.id, "CUSTOMER")).balance).toBe(700n);
    expect(await myPayments(c1.id)).toHaveLength(1);
    expect(await mySettlements(c2.id)).toEqual([]);
  });

  it("CSV export is admin-only and neutralises formulas", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    // A name that would run as a spreadsheet formula if exported raw.
    await db.user.update({ where: { id: c.id }, data: { name: "=HYPERLINK(1)" } });
    await fin.adjustWallet({ ownerId: c.id, walletType: "CUSTOMER", amount: 100n, reason: "جبران تأخیر", requestKey: "req-csv-0001" }, admin);
    const req = () => new Request("http://x/admin/finance/ledger/export");
    expect((await exportCsv(req())).status).toBe(404);
    sessionToken = (await createSession(c.id)).token;
    expect((await exportCsv(req())).status).toBe(404);
    sessionToken = (await createSession(admin.id)).token;
    const res = await exportCsv(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const text = await res.text();
    expect(text).toContain("amount_rials");
    expect(text).toContain("'=HYPERLINK");
    expect(text).not.toMatch(/,"=HYPERLINK/);
  });
});
