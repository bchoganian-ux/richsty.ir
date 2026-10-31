import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-support-"));
process.env.UPLOAD_DIR = uploadDir;

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { can, ticketParty, TICKET_STATUSES, type TicketAction, type TicketParty } from "@/lib/support/access";
import * as support from "@/lib/support/service";
import { listTicketsForStylist } from "@/lib/support/queries";
import { markAllRead, markRead, notify, safeLink, unreadCount } from "@/lib/notifications/service";
import { channels } from "@/lib/notifications/channels";
import * as booking from "@/lib/booking/service";
import { changeOrderStatus } from "@/lib/shop/service";
import { fakeMarkPaid } from "@/lib/payments/providers/fake";
import { handleCallback, startPayment } from "@/lib/payments/service";
import { completeRefund, saveFinanceSettings, settleBooking } from "@/lib/finance/settlements";
import { resetDb } from "../support/reset";

process.env.PAYMENT_PROVIDER = "fake";
afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function mk(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER") {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0918${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null } as const;
}
async function bookingFor(customerId: string, stylistId: string, extra: Record<string, unknown> = {}) {
  const start = new Date(Date.now() + 3 * 86400000);
  return db.booking.create({ data: { customerId, stylistId, itemName: "کوتاهی", startsAt: start, endsAt: new Date(start.getTime() + 3600000), durationMin: 60, priceRials: 1000000n, status: "AWAITING_APPOINTMENT", ...extra } });
}
const orderFor = (customerId: string) => db.order.create({ data: { customerId, status: "PENDING_PAYMENT", fulfillment: "PICKUP", contactPhone: "09120000000", subtotalRials: 500000n, totalRials: 500000n } });
const png = async () => new File([new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#222" } }).png().toBuffer())], "a.png", { type: "image/png" });
const input = (over: Partial<support.CreateTicketInput> = {}): support.CreateTicketInput => ({ subject: "مشکل در نوبت", description: "توضیح کامل مشکل من", categoryId: null, bookingId: null, orderId: null, productId: null, ...over });
const notes = (userId: string) => db.notification.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });

describe("permission matrix (pure)", () => {
  const parties: TicketParty[] = ["CUSTOMER", "STYLIST", "ADMIN"];
  const actions: TicketAction[] = ["view", "reply", "internalNote", "viewInternal", "close", "reopen", "resolve", "setStatus", "assign", "setPriority", "setCategory", "archive"];

  it("customers never see/write internal notes nor manage; stylists never close/archive/assign; archived is read-only for non-admins", () => {
    for (const status of TICKET_STATUSES)
      for (const action of actions) {
        const t = { status, closedAt: null };
        if (["internalNote", "viewInternal", "resolve", "setStatus", "assign", "setPriority", "setCategory", "archive"].includes(action)) expect(can("CUSTOMER", action, t), `${action} ${status}`).toBe(false);
        if (["close", "reopen", "setStatus", "assign", "setPriority", "setCategory", "archive"].includes(action)) expect(can("STYLIST", action, t), `stylist ${action} ${status}`).toBe(false);
        if (status === "ARCHIVED" && action !== "view" && action !== "viewInternal") for (const p of parties) expect(can(p, action, t), `${p} ${action} archived`).toBe(false);
      }
  });
  it("reopen window for customers is 30 days after closing; admin any time", () => {
    const closed = (days: number) => ({ status: "CLOSED" as const, closedAt: new Date(Date.now() - days * 86400000) });
    expect(can("CUSTOMER", "reopen", closed(10))).toBe(true);
    expect(can("CUSTOMER", "reopen", closed(31))).toBe(false);
    expect(can("ADMIN", "reopen", closed(400))).toBe(true);
    expect(can("ADMIN", "archive", { status: "OPEN", closedAt: null })).toBe(false);
    expect(can("ADMIN", "archive", { status: "CLOSED", closedAt: new Date() })).toBe(true);
  });
  it("party: owner customer, CURRENT booking stylist, admin; nobody else", () => {
    const t = { customerId: "c1", bookingStylistId: "s1" };
    expect(ticketParty(t, { id: "c1", role: "CUSTOMER" })).toBe("CUSTOMER");
    expect(ticketParty(t, { id: "c2", role: "CUSTOMER" })).toBeNull();
    expect(ticketParty(t, { id: "s1", role: "STYLIST" })).toBe("STYLIST");
    expect(ticketParty(t, { id: "s2", role: "STYLIST" })).toBeNull();
    expect(ticketParty({ customerId: "c1", bookingStylistId: null }, { id: "s1", role: "STYLIST" })).toBeNull();
    expect(ticketParty(t, { id: "x", role: "SUPER_ADMIN" })).toBe("ADMIN");
  });
});

describe("tickets", () => {
  it("customers can only attach their OWN booking/order (IDOR); stylists/admins cannot create", async () => {
    const c1 = await mk("CUSTOMER");
    const c2 = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const b2 = await bookingFor(c2.id, s.id);
    const o2 = await orderFor(c2.id);
    await expect(support.createTicket(input({ bookingId: b2.id }), c1)).rejects.toThrow("نوبت پیدا نشد.");
    await expect(support.createTicket(input({ orderId: o2.id }), c1)).rejects.toThrow("سفارش پیدا نشد.");
    await expect(support.createTicket(input({ bookingId: b2.id, orderId: o2.id }), c2)).rejects.toThrow(/یک مورد/);
    await expect(support.createTicket(input(), s)).rejects.toThrow(support.TicketError);
    expect(await db.ticket.count()).toBe(0);
  });

  it("routing: booking ticket → its stylist (notified); other tickets → admin queue (admins notified)", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const other = await mk("STYLIST");
    const b = await bookingFor(c.id, s.id);
    const t1 = await support.createTicket(input({ bookingId: b.id }), c);
    const t2 = await support.createTicket(input({ orderId: (await orderFor(c.id)).id }), c);
    expect((await notes(s.id)).map((n) => n.link)).toEqual([`/stylist/tickets/${t1.id}`]);
    expect((await notes(admin.id)).map((n) => n.link)).toEqual([`/admin/tickets/${t2.id}`]);
    expect(await support.getTicketForViewer(t1.id, s)).not.toBeNull();
    expect(await support.getTicketForViewer(t2.id, s)).toBeNull();
    expect(await support.getTicketForViewer(t1.id, other)).toBeNull();
    expect(await support.getTicketForViewer(t1.id, admin)).not.toBeNull();
  });

  it("replies drive status; internal notes are hidden from the customer (messages and attachments)", async () => {
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    const b = await bookingFor(c.id, s.id);
    const t = await support.createTicket(input({ bookingId: b.id }), c);
    await support.replyToTicket(t.id, "سلام، بررسی می‌کنم", s);
    expect((await db.ticket.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("AWAITING_CUSTOMER");
    await support.replyToTicket(t.id, "یادداشت داخلی: مشتری قبلاً هم شکایت داشت", s, { internal: true, attachment: await png() });
    await support.replyToTicket(t.id, "ممنون", c);
    expect((await db.ticket.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("AWAITING_STAFF");
    await expect(support.replyToTicket(t.id, "می‌خواهم داخلی بنویسم", c, { internal: true })).rejects.toThrow(support.TicketError);

    const forCustomer = (await support.getTicketForViewer(t.id, c))!;
    expect(forCustomer.ticket.messages.map((m) => m.body)).toEqual(["سلام، بررسی می‌کنم", "ممنون"]);
    expect(JSON.stringify(forCustomer)).not.toContain("یادداشت داخلی");
    const forStylist = (await support.getTicketForViewer(t.id, s))!;
    expect(forStylist.ticket.messages).toHaveLength(3);
    const internalAtt = forStylist.ticket.messages.find((m) => m.isInternal)!.attachments[0].id;
    expect(await support.attachmentUploadForViewer(internalAtt, c)).toBeNull();
    expect(await support.attachmentUploadForViewer(internalAtt, s)).toBeTruthy();
    // Customer got notified for the staff reply only, not for the internal note.
    expect((await notes(c.id)).map((n) => n.type)).toEqual(["ticket.reply"]);
  });

  it("booking reassignment moves stylist access", async () => {
    const c = await mk("CUSTOMER");
    const s1 = await mk("STYLIST");
    const s2 = await mk("STYLIST");
    const b = await bookingFor(c.id, s1.id);
    const t = await support.createTicket(input({ bookingId: b.id }), c);
    expect(await listTicketsForStylist(s1.id)).toHaveLength(1);
    await db.booking.update({ where: { id: b.id }, data: { stylistId: s2.id } });
    expect(await support.getTicketForViewer(t.id, s1)).toBeNull();
    await expect(support.replyToTicket(t.id, "پاسخ قدیمی", s1)).rejects.toThrow("تیکت پیدا نشد.");
    expect(await support.getTicketForViewer(t.id, s2)).not.toBeNull();
    expect(await listTicketsForStylist(s1.id)).toHaveLength(0);
    expect(await listTicketsForStylist(s2.id)).toHaveLength(1);
  });

  it("customer close/reopen; admin assign, priority, archive (no delete); archived is read-only", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const other = await mk("CUSTOMER");
    const t = await support.createTicket(input(), c);
    await expect(support.changeTicketStatus(t.id, "CLOSED", other)).rejects.toThrow("تیکت پیدا نشد.");
    await expect(support.changeTicketStatus(t.id, "ARCHIVED", admin)).rejects.toThrow(support.TicketError);
    expect(await support.changeTicketStatus(t.id, "CLOSED", c)).toBe(true);
    expect(await support.changeTicketStatus(t.id, "CLOSED", c)).toBe(false); // idempotent
    await expect(support.replyToTicket(t.id, "دوباره", c)).rejects.toThrow(support.TicketError);
    await support.changeTicketStatus(t.id, "OPEN", c); // reopen within 30 days
    await support.assignTicket(t.id, admin.id, admin);
    await expect(support.assignTicket(t.id, c.id, admin)).rejects.toThrow(/مدیران/);
    await support.setTicketMeta(t.id, { priority: "URGENT" }, admin);
    await expect(support.setTicketMeta(t.id, { priority: "LOW" }, c)).rejects.toThrow(support.TicketError);
    await support.changeTicketStatus(t.id, "CLOSED", admin);
    await support.changeTicketStatus(t.id, "ARCHIVED", admin);
    await expect(support.changeTicketStatus(t.id, "OPEN", c)).rejects.toThrow(support.TicketError);
    await expect(support.replyToTicket(t.id, "x پیام", admin)).rejects.toThrow(support.TicketError);
    expect(await db.ticket.count()).toBe(1);
    const events = await db.ticketEvent.findMany({ where: { ticketId: t.id } });
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(["CREATED", "STATUS", "ASSIGN", "PRIORITY"]));
    expect(await db.auditLog.count({ where: { action: { in: ["ticket.assigned", "ticket.status_changed"] } } })).toBeGreaterThanOrEqual(3);
  });
});

describe("notifications", () => {
  it("links must be relative same-site paths", () => {
    expect(safeLink("/account/orders/x")).toBe("/account/orders/x");
    for (const bad of ["https://evil.example", "//evil.example", "javascript:alert(1)", "/\\evil", "x".repeat(400)]) expect(safeLink(bad)).toBeNull();
  });

  it("notify stores only own rows; mark read is per user; SMS/email channels are disabled", async () => {
    const a = await mk("CUSTOMER");
    const b = await mk("CUSTOMER");
    await notify(db, [
      { userId: a.id, type: "order.status", title: "t", body: "b", link: "https://evil.example" },
      { userId: b.id, type: "order.status", title: "t", body: "b", link: "/ok" },
    ]);
    expect((await notes(a.id))[0].link).toBeNull();
    const nb = (await notes(b.id))[0];
    expect(await markRead(a.id, nb.id)).toBeNull(); // not a's notification
    expect(await unreadCount(b.id)).toBe(1);
    expect(await markAllRead(b.id)).toBe(1);
    expect(await unreadCount(b.id)).toBe(0);
    expect(channels.every((c) => !c.enabled)).toBe(true);
  });

  it("booking request/status, order status, payment, refund and settlement notify the right people (not the actor)", async () => {
    const admin = await mk("SUPER_ADMIN");
    const c = await mk("CUSTOMER");
    const s = await mk("STYLIST");
    // Booking request -> stylist; stylist accepts -> customer.
    await db.bookingSetting.create({ data: { id: "booking", slotStepMin: 30 } });
    const svc = await db.service.create({ data: { name: "کوتاهی", slug: "cut-n", priceRials: 1000000n, durationMin: 60 } });
    await db.stylistService.create({ data: { stylistId: s.id, serviceId: svc.id } });
    await booking.saveWeeklySchedule(s.id, Array.from({ length: 7 }, () => ({ working: [{ startMin: 540, endMin: 1020 }], breaks: [] })), admin);
    const { addDays, fromTehran, tehranDate } = await import("@/lib/booking/time");
    const bk = await booking.createBooking({ serviceId: svc.id, stylistId: s.id, startsAt: fromTehran(addDays(tehranDate(new Date()), 3), 600), customerNote: null }, c);
    expect((await notes(s.id)).map((n) => n.type)).toEqual(["booking.requested"]);
    await booking.changeStatus(bk.id, "AWAITING_APPOINTMENT", s);
    expect((await notes(c.id)).map((n) => n.type)).toEqual(["booking.status"]);
    expect((await notes(s.id)).length).toBe(1); // actor not notified

    // Order status by admin -> customer; payment verified -> customer.
    const o = await orderFor(c.id);
    const { paymentId } = await startPayment({ purpose: "ORDER", id: o.id }, c);
    const authority = (await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).authority!;
    await fakeMarkPaid(authority);
    await handleCallback({ authority, status: "OK" });
    await changeOrderStatus(o.id, "REFUND_PENDING", admin, "انصراف");
    await completeRefund({ kind: "order", id: o.id }, "WALLET", "", admin);
    const types = (await notes(c.id)).map((n) => n.type);
    expect(types).toEqual(expect.arrayContaining(["payment.verified", "order.status", "refund.completed"]));

    // Settlement -> stylist.
    await saveFinanceSettings({ salonCommissionPercent: 20, refundPolicyText: null, allowStylistWithdrawal: false }, admin);
    const done = await bookingFor(c.id, s.id, { status: "COMPLETED", paymentStatus: "PAID" });
    const { post } = await import("@/lib/finance/ledger");
    await post({ type: "MANUAL_PAYMENT", idempotencyKey: `manual:booking:${done.id}`, description: "تست", bookingId: done.id, entries: [{ wallet: { type: "CASH_CLEARING" }, amount: -1000000n }, { wallet: { type: "SALON_REVENUE" }, amount: 1000000n }] });
    await settleBooking(done.id);
    expect((await notes(s.id)).map((n) => n.type)).toContain("settlement.created");

    // No notification text contains a phone number.
    const all = await db.notification.findMany();
    for (const n of all) expect(`${n.title} ${n.body}`).not.toMatch(/09\d{9}/);
  });
});
