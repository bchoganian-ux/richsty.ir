import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-booking-"));
process.env.UPLOAD_DIR = uploadDir;

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { computeSlots, validateRanges } from "@/lib/booking/availability";
import { addDays, fromTehran, tehranDate, tehranMinutes, weekdayOf } from "@/lib/booking/time";
import { BOOKING_STATUSES, checkTransition, TRANSITIONS, type BookingStatusName, type Party } from "@/lib/booking/state-machine";
import * as booking from "@/lib/booking/service";
import { readPrivateUpload, readPublicMedia } from "@/lib/uploads/service";
import { resetDb } from "../support/reset";

afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  await resetDb();
});

const H = 3_600_000;

describe("Tehran time (fixed +03:30, no DST)", () => {
  it("converts between Tehran wall time and UTC", () => {
    const d = fromTehran("2026-11-01", 9 * 60);
    expect(d.toISOString()).toBe("2026-11-01T05:30:00.000Z");
    expect(tehranDate(new Date("2026-10-31T21:00:00Z"))).toBe("2026-11-01"); // 00:30 Tehran
    expect(tehranMinutes(new Date("2026-10-31T21:00:00Z"))).toBe(30);
    // Former DST dates behave the same as any other day.
    expect(fromTehran("2026-03-22", 0).toISOString()).toBe("2026-03-21T20:30:00.000Z");
    expect(fromTehran("2026-09-22", 0).toISOString()).toBe("2026-09-21T20:30:00.000Z");
  });
  it("weekday is Saturday-first", () => {
    expect(weekdayOf("2026-10-31")).toBe(0); // Saturday
    expect(weekdayOf("2026-11-06")).toBe(6); // Friday
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("availability", () => {
  const now = new Date("2026-11-01T03:00:00Z"); // 06:30 Tehran, Sunday 2026-11-01
  const base = { date: "2026-11-02", durationMin: 60, working: [{ startMin: 9 * 60, endMin: 13 * 60 }], breaks: [], blocked: [], stepMin: 30, now, minLeadMinutes: 120, horizonDays: 30 };
  const hhmm = (ds: Date[]) => ds.map((d) => { const m = tehranMinutes(d); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });

  it("fits the full duration inside working hours, on the step grid", () => {
    expect(hhmm(computeSlots(base))).toEqual(["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00"]);
    expect(hhmm(computeSlots({ ...base, working: [{ startMin: 9 * 60 + 10, endMin: 11 * 60 }] }))).toEqual(["09:30", "10:00"]);
    expect(computeSlots({ ...base, durationMin: 300 })).toEqual([]);
  });
  it("skips breaks, time off and existing bookings (touching edges are fine)", () => {
    const breaks = [{ startMin: 11 * 60, endMin: 11 * 60 + 30 }];
    expect(hhmm(computeSlots({ ...base, breaks }))).toEqual(["09:00", "09:30", "10:00", "11:30", "12:00"]);
    const blocked = [{ start: fromTehran("2026-11-02", 10 * 60), end: fromTehran("2026-11-02", 11 * 60) }];
    expect(hhmm(computeSlots({ ...base, blocked }))).toEqual(["09:00", "11:00", "11:30", "12:00"]);
  });
  it("respects the lead time and the booking horizon", () => {
    const today = { ...base, date: "2026-11-01" }; // now 06:30, lead 2h -> from 08:30
    expect(hhmm(computeSlots({ ...today, now: new Date("2026-11-01T05:00:00Z") }))).toEqual(["10:30", "11:00", "11:30", "12:00"]); // now 08:30 + 2h lead -> earliest 10:30 (inclusive)
    expect(computeSlots({ ...base, date: "2026-12-02" })).toEqual([]); // beyond 30 days
    expect(computeSlots({ ...base, date: "2026-10-31" })).toEqual([]); // past
    expect(computeSlots({ ...base, date: "2026-12-01" }).length).toBeGreaterThan(0); // last day of horizon
  });
  it("validates daily ranges", () => {
    expect(validateRanges([{ startMin: 540, endMin: 780 }, { startMin: 840, endMin: 1200 }])).toBeNull();
    expect(validateRanges([{ startMin: 600, endMin: 540 }])).toMatch(/بعد از/);
    expect(validateRanges([{ startMin: 540, endMin: 780 }, { startMin: 700, endMin: 900 }])).toMatch(/هم‌پوشانی/);
    expect(validateRanges([{ startMin: -1, endMin: 30 }])).toBeTruthy();
  });
});

describe("state machine", () => {
  const start = new Date("2026-11-10T08:00:00Z");
  const ctx = (over: Partial<Parameters<typeof checkTransition>[3]> = {}) => ({ now: new Date("2026-11-05T08:00:00Z"), startsAt: start, customerChangeCutoffHours: 24, customerConfirmRequired: true, afterPhotos: 1, reason: "دلیل", ...over });
  const parties: Party[] = ["CUSTOMER", "STYLIST", "ADMIN"];

  it("every (from, to, party) not in the table is refused; repeating the current status is a no-op", () => {
    for (const from of BOOKING_STATUSES)
      for (const to of BOOKING_STATUSES)
        for (const party of parties) {
          const r = checkTransition(from, to, party, ctx({ now: new Date("2026-11-10T09:00:00Z") }));
          if (from === to) expect(r).toEqual({ ok: true, noop: true });
          else if (!TRANSITIONS.some((t) => t.from === from && t.to === to && t.parties.includes(party))) expect(r.ok, `${from}->${to} by ${party}`).toBe(false);
        }
  });

  it("allowed transitions per role", () => {
    const ok = (from: BookingStatusName, to: BookingStatusName, p: Party, c = ctx()) => checkTransition(from, to, p, c).ok;
    expect(ok("PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "STYLIST")).toBe(true);
    expect(ok("PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "CUSTOMER")).toBe(false);
    expect(ok("PENDING_STYLIST_REVIEW", "REJECTED", "STYLIST", ctx({ reason: "" }))).toBe(false); // reason required
    expect(ok("PENDING_STYLIST_REVIEW", "REJECTED", "STYLIST")).toBe(true);
    expect(ok("AWAITING_APPOINTMENT", "CANCELLED", "STYLIST")).toBe(false);
    expect(ok("AWAITING_APPOINTMENT", "NO_SHOW", "CUSTOMER", ctx({ now: start }))).toBe(false);
    expect(ok("AWAITING_FINAL_CONFIRMATION", "COMPLETED", "CUSTOMER")).toBe(true);
    expect(ok("AWAITING_FINAL_CONFIRMATION", "COMPLETED", "STYLIST")).toBe(false);
    for (const t of TRANSITIONS) expect(t.parties).toContain("ADMIN");
  });

  it("customer cancel/reschedule only until the cutoff; admin any time", () => {
    const late = ctx({ now: new Date(start.getTime() - 23 * H) });
    const onTime = ctx({ now: new Date(start.getTime() - 24 * H) });
    expect(checkTransition("AWAITING_APPOINTMENT", "CANCELLED", "CUSTOMER", onTime).ok).toBe(true);
    expect(checkTransition("AWAITING_APPOINTMENT", "CANCELLED", "CUSTOMER", late)).toMatchObject({ ok: false, error: expect.stringMatching(/تماس/) });
    expect(checkTransition("AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED", "CUSTOMER", late).ok).toBe(false);
    expect(checkTransition("AWAITING_APPOINTMENT", "CANCELLED", "ADMIN", late).ok).toBe(true);
  });

  it("arrival window, no-show after start, after photo required, customer confirmation setting", () => {
    expect(checkTransition("AWAITING_APPOINTMENT", "IN_PROGRESS", "STYLIST", ctx({ now: new Date(start.getTime() - 2 * H) })).ok).toBe(false);
    expect(checkTransition("AWAITING_APPOINTMENT", "IN_PROGRESS", "STYLIST", ctx({ now: new Date(start.getTime() - 0.5 * H) })).ok).toBe(true);
    expect(checkTransition("AWAITING_APPOINTMENT", "NO_SHOW", "STYLIST", ctx({ now: new Date(start.getTime() - 60_000) })).ok).toBe(false);
    expect(checkTransition("AWAITING_APPOINTMENT", "NO_SHOW", "STYLIST", ctx({ now: start })).ok).toBe(true);
    expect(checkTransition("IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION", "STYLIST", ctx({ afterPhotos: 0 })).ok).toBe(false);
    expect(checkTransition("IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION", "STYLIST", ctx()).ok).toBe(true);
    expect(checkTransition("IN_PROGRESS", "COMPLETED", "STYLIST", ctx()).ok).toBe(false); // customer must confirm
    expect(checkTransition("IN_PROGRESS", "COMPLETED", "STYLIST", ctx({ customerConfirmRequired: false })).ok).toBe(true);
    expect(checkTransition("IN_PROGRESS", "COMPLETED", "STYLIST", ctx({ customerConfirmRequired: false, afterPhotos: 0 })).ok).toBe(false);
  });
});

// ---- Service-level tests with the test DB ----

let seq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER") {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0914${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null } as const;
}

/** A stylist working every day 09:00–17:00 (lunch 13:00–13:30) offering a 60-min service. */
async function setup(settings: Partial<booking.BookingSettings> = {}) {
  const admin = await mkUser("SUPER_ADMIN");
  const stylist = await mkUser("STYLIST");
  const other = await mkUser("STYLIST");
  const customer = await mkUser("CUSTOMER");
  const customer2 = await mkUser("CUSTOMER");
  await db.bookingSetting.create({ data: { id: "booking", slotStepMin: 30, ...settings } });
  const service = await db.service.create({ data: { name: "کوتاهی", slug: "cut", priceRials: 1500000n, durationMin: 60 } });
  await db.stylistService.create({ data: { stylistId: stylist.id, serviceId: service.id } });
  const week = Array.from({ length: 7 }, () => ({ working: [{ startMin: 540, endMin: 1020 }], breaks: [{ startMin: 780, endMin: 810 }] }));
  await booking.saveWeeklySchedule(stylist.id, week, admin);
  return { admin, stylist, other, customer, customer2, service };
}
/** A slot 3 days from now at 10:00 Tehran. */
const slot = (days = 3, min = 600) => fromTehran(addDays(tehranDate(new Date()), days), min);

describe("booking service", () => {
  it("creates a booking with price/name snapshot and the initial status from settings", async () => {
    const { customer, stylist, service } = await setup();
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: "موی کوتاه" }, customer);
    expect(b).toMatchObject({ status: "PENDING_STYLIST_REVIEW", priceRials: 1500000n, itemName: "کوتاهی", durationMin: 60 });
    expect(b.endsAt.getTime() - b.startsAt.getTime()).toBe(60 * 60_000);
    await db.service.update({ where: { id: service.id }, data: { priceRials: 9999999n, name: "تغییر" } });
    expect(await db.booking.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ priceRials: 1500000n, itemName: "کوتاهی" });
    expect(await db.bookingStatusHistory.count({ where: { bookingId: b.id, fromStatus: null } })).toBe(1);
  });

  it("without stylist approval the booking starts confirmed", async () => {
    const { customer, stylist, service } = await setup({ stylistApprovalRequired: false });
    expect((await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer)).status).toBe("AWAITING_APPOINTMENT");
  });

  it("rejects stylists who do not offer the service, off-grid times, breaks and inactive services", async () => {
    const { customer, stylist, other, service } = await setup();
    await expect(booking.createBooking({ serviceId: service.id, stylistId: other.id, startsAt: slot(), customerNote: null }, customer)).rejects.toThrow(booking.BookingError);
    await expect(booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(3, 610), customerNote: null }, customer)).rejects.toThrow(/آزاد نیست/);
    await expect(booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(3, 750), customerNote: null }, customer)).rejects.toThrow(/آزاد نیست/); // runs into lunch
    await db.service.update({ where: { id: service.id }, data: { isBookable: false } });
    await expect(booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer)).rejects.toThrow(/در دسترس نیست/);
  });

  it("10 parallel bookings for the same slot: exactly one succeeds", async () => {
    const { customer, customer2, stylist, service } = await setup();
    const start = slot();
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) => booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: start, customerNote: null }, i % 2 ? customer : customer2)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r): r is PromiseRejectedResult => r.status === "rejected")) expect(r.reason).toBeInstanceOf(booking.BookingError);
    expect(await db.booking.count({ where: { stylistId: stylist.id } })).toBe(1);
  });

  it("parallel overlapping (not identical) slots: only one wins", async () => {
    const { customer, customer2, stylist, service } = await setup();
    const results = await Promise.allSettled([
      booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(3, 600), customerNote: null }, customer),
      booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(3, 630), customerNote: null }, customer2),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("cancelled bookings free the slot; time off blocks it", async () => {
    const { customer, stylist, service, admin } = await setup();
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    await booking.changeStatus(b.id, "CANCELLED", customer);
    await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    await booking.addTimeOff(stylist.id, { startsAt: slot(4, 0), endsAt: slot(5, 0), reason: "مرخصی" }, admin);
    const item = (await booking.resolveItem({ serviceId: service.id }))!;
    expect(await booking.getSlots(stylist.id, item, addDays(tehranDate(new Date()), 4))).toEqual([]);
  });

  it("full flow with history, idempotent repeats and the after-photo rule", async () => {
    const { customer, stylist, service } = await setup({ minLeadMinutes: 0 });
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    await booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist);
    expect((await booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist)).changed).toBe(false); // repeat = no-op
    const atStart = b.startsAt;
    await booking.changeStatus(b.id, "IN_PROGRESS", stylist, { now: atStart });
    expect(await db.booking.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ arrivedAt: atStart, arrivedById: stylist.id });
    await expect(booking.changeStatus(b.id, "AWAITING_FINAL_CONFIRMATION", stylist)).rejects.toThrow(/عکس/);
    const png = new File([new Uint8Array(await sharp({ create: { width: 30, height: 30, channels: 3, background: "#456" } }).png().toBuffer())], "a.png", { type: "image/png" });
    await expect(booking.addBookingPhoto(b.id, "AFTER", { file: png, alt: "بعد" }, customer)).rejects.toThrow(booking.BookingError);
    const photo = await booking.addBookingPhoto(b.id, "AFTER", { file: png, alt: "بعد" }, stylist);
    await booking.changeStatus(b.id, "AWAITING_FINAL_CONFIRMATION", stylist);
    await expect(booking.changeStatus(b.id, "COMPLETED", stylist)).rejects.toThrow(booking.BookingError);
    await booking.changeStatus(b.id, "COMPLETED", customer);
    const h = await db.bookingStatusHistory.findMany({ where: { bookingId: b.id }, orderBy: { createdAt: "asc" } });
    expect(h.map((x) => x.toStatus)).toEqual(["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION", "COMPLETED"]);

    // Private photo: stored outside the public folder, never served by /media.
    const up = await db.upload.findFirstOrThrow({ where: { bookingPhotos: { some: { id: photo.id } } } });
    expect(up.visibility).toBe("PRIVATE");
    expect(await readPublicMedia(up.path)).toBeNull();
    expect(await readPrivateUpload(up.id)).not.toBeNull();
  });

  it("parallel duplicate status changes apply once", async () => {
    const { customer, stylist, service } = await setup();
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    const r = await Promise.all(Array.from({ length: 5 }, () => booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist)));
    expect(r.filter((x) => x.changed)).toHaveLength(1);
    expect(await db.bookingStatusHistory.count({ where: { bookingId: b.id, toStatus: "AWAITING_APPOINTMENT" } })).toBe(1);
  });

  it("IDOR: other customers and other stylists cannot see or change a booking or its photos", async () => {
    const { customer, customer2, stylist, other, service, admin } = await setup();
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    const png = new File([new Uint8Array(await sharp({ create: { width: 30, height: 30, channels: 3, background: "#456" } }).png().toBuffer())], "a.png", { type: "image/png" });
    const photo = await booking.addBookingPhoto(b.id, "BEFORE", { file: png, alt: "قبل" }, customer);
    for (const v of [customer2, other]) {
      expect(await booking.getBookingForViewer(b.id, v)).toBeNull();
      expect(await booking.photoUploadForViewer(photo.id, v)).toBeNull();
      await expect(booking.changeStatus(b.id, "CANCELLED", v)).rejects.toThrow("رزرو پیدا نشد.");
      await expect(booking.changeStatus(b.id, "AWAITING_APPOINTMENT", v)).rejects.toThrow("رزرو پیدا نشد.");
      await expect(booking.addBookingPhoto(b.id, "BEFORE", { file: png, alt: "x" }, v)).rejects.toThrow("رزرو پیدا نشد.");
    }
    for (const v of [customer, stylist, admin]) {
      expect(await booking.getBookingForViewer(b.id, v)).not.toBeNull();
      expect(await booking.photoUploadForViewer(photo.id, v)).toBeTruthy();
    }
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PENDING_STYLIST_REVIEW");
  });

  it("reschedule: request within policy, approve moves the time, decline keeps it", async () => {
    const { customer, stylist, service } = await setup();
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    await booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist);
    await expect(booking.changeStatus(b.id, "RESCHEDULE_REQUESTED", customer)).rejects.toThrow(booking.BookingError);
    await booking.requestReschedule(b.id, slot(5, 660), customer);
    await booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist, { approveReschedule: true });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).startsAt.getTime()).toBe(slot(5, 660).getTime());
    await booking.requestReschedule(b.id, slot(6, 660), customer);
    await booking.changeStatus(b.id, "AWAITING_APPOINTMENT", stylist, { approveReschedule: false });
    expect(await db.booking.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ startsAt: slot(5, 660), requestedStartsAt: null });
  });

  it("late cancel by the customer is refused (no fee is charged); admin can cancel", async () => {
    const { customer, stylist, service, admin } = await setup({ minLeadMinutes: 0 });
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(1, 600), customerNote: null }, customer);
    const late = new Date(b.startsAt.getTime() - 2 * H);
    await expect(booking.changeStatus(b.id, "CANCELLED", customer, { now: late })).rejects.toThrow(/تماس/);
    await booking.changeStatus(b.id, "CANCELLED", admin, { now: late, reason: "درخواست تلفنی" });
    expect(await db.booking.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ status: "CANCELLED", paymentStatus: "UNPAID" });
  });

  it("schedules: stylist edits only their own; validation on overlaps", async () => {
    const { stylist, other, customer } = await setup();
    const week = Array.from({ length: 7 }, () => ({ working: [{ startMin: 600, endMin: 900 }], breaks: [] }));
    await booking.saveWeeklySchedule(stylist.id, week, stylist);
    await expect(booking.saveWeeklySchedule(stylist.id, week, other)).rejects.toThrow(booking.BookingError);
    await expect(booking.saveWeeklySchedule(stylist.id, week, customer)).rejects.toThrow(booking.BookingError);
    const bad = [...week];
    bad[2] = { working: [{ startMin: 600, endMin: 900 }, { startMin: 800, endMin: 1000 }], breaks: [] };
    await expect(booking.saveWeeklySchedule(stylist.id, bad, stylist)).rejects.toThrow(/هم‌پوشانی/);
    expect(await db.stylistWorkingHours.count({ where: { stylistId: stylist.id } })).toBe(7);
  });

  it("services with bookings cannot be hard-deleted", async () => {
    const { customer, stylist, service, admin } = await setup();
    await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: slot(), customerNote: null }, customer);
    const { deleteService, CatalogError } = await import("@/lib/catalog/service");
    await expect(deleteService(service.id, admin)).rejects.toThrow(CatalogError);
  });
});
