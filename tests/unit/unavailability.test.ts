import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { describeRule, expandRule, jalaliParts, ruleMatches, ruleOverlaps, validateRule, type RecurringRule } from "@/lib/booking/recurrence";
import { addDays, fromTehran, tehranDate, tehranMinutes } from "@/lib/booking/time";
import * as booking from "@/lib/booking/service";
import { resetDb } from "../support/reset";

const rule = (r: Partial<RecurringRule>): RecurringRule => ({ kind: "DAILY", startMin: 600, endMin: 720, weekdays: 0, monthDay: null, monthWeek: null, monthWeekday: null, startDate: null, endDate: null, ...r });
const days = (r: RecurringRule, from: string, to: string) => expandRule(r, from, to).map((o) => tehranDate(o.start));

describe("recurrence rules (pure)", () => {
  it("Jalali parts match known dates", () => {
    expect(jalaliParts("2026-03-21")).toEqual({ y: 1405, m: 1, d: 1 });
    expect(jalaliParts("2026-09-22")).toEqual({ y: 1405, m: 6, d: 31 });
    expect(jalaliParts("2026-09-23")).toEqual({ y: 1405, m: 7, d: 1 });
  });

  it("daily: every day, within start/end dates (inclusive), Tehran times", () => {
    const r = rule({ startDate: "2026-11-03", endDate: "2026-11-05" });
    expect(days(r, "2026-11-01", "2026-11-10")).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    const [o] = expandRule(r, "2026-11-03", "2026-11-03");
    expect(o.start.toISOString()).toBe("2026-11-03T06:30:00.000Z"); // 10:00 Tehran
    expect(tehranMinutes(o.end)).toBe(720);
    // Whole day = Tehran midnight to midnight.
    const [full] = expandRule(rule({ startMin: 0, endMin: 1440 }), "2026-11-03", "2026-11-03");
    expect(full.end.getTime() - full.start.getTime()).toBe(24 * 3_600_000);
    expect(tehranDate(full.start)).toBe("2026-11-03");
  });

  it("weekly: chosen weekdays only (Saturday = 0)", () => {
    const r = rule({ kind: "WEEKLY", weekdays: (1 << 0) | (1 << 2) }); // Saturday + Monday
    expect(days(r, "2026-10-31", "2026-11-13")).toEqual(["2026-10-31", "2026-11-02", "2026-11-07", "2026-11-09"]);
    expect(days({ ...r, endDate: "2026-11-06" }, "2026-10-31", "2026-11-13")).toEqual(["2026-10-31", "2026-11-02"]);
  });

  it("monthly day-of-month follows the Jalali calendar; the 31st skips 30-day months and Esfand skips 30", () => {
    expect(days(rule({ kind: "MONTHLY_DAY", monthDay: 1 }), "2026-09-01", "2026-11-30")).toEqual(["2026-09-23", "2026-10-23", "2026-11-22"]);
    // Shahrivar has 31 days, Mehr and Aban have 30.
    expect(days(rule({ kind: "MONTHLY_DAY", monthDay: 31 }), "2026-09-01", "2026-11-30")).toEqual(["2026-09-22"]);
    // Esfand 1405 has 29 days.
    expect(days(rule({ kind: "MONTHLY_DAY", monthDay: 30 }), "2027-02-01", "2027-03-31")).toEqual(["2027-02-19"]);
  });

  it("monthly nth weekday: first and last Saturday of Jalali months", () => {
    const first = rule({ kind: "MONTHLY_WEEKDAY", monthWeek: 1, monthWeekday: 0 });
    expect(days(first, "2026-10-01", "2026-11-30")).toEqual(["2026-10-24", "2026-11-28"]); // 2 Aban, 7 Azar
    const last = rule({ kind: "MONTHLY_WEEKDAY", monthWeek: -1, monthWeekday: 0 });
    expect(days(last, "2026-10-01", "2026-11-30")).toEqual(["2026-10-17", "2026-11-21"]); // 25 Mehr, 30 Aban
    expect(ruleMatches(first, "2026-10-31")).toBe(false);
  });

  it("overlap with a booking interval (touching edges do not overlap)", () => {
    const r = rule({ kind: "WEEKLY", weekdays: 1 << 0 }); // Saturdays 10:00–12:00
    const iv = (date: string, a: number, b: number) => ({ start: fromTehran(date, a), end: fromTehran(date, b) });
    expect(ruleOverlaps(r, iv("2026-10-31", 660, 720), tehranDate)).toBe(true);
    expect(ruleOverlaps(r, iv("2026-10-31", 720, 780), tehranDate)).toBe(false);
    expect(ruleOverlaps(r, iv("2026-10-31", 540, 600), tehranDate)).toBe(false);
    expect(ruleOverlaps(r, iv("2026-11-01", 660, 720), tehranDate)).toBe(false); // Sunday
  });

  it("validation and Persian description", () => {
    expect(validateRule(rule({ startMin: 720, endMin: 600 }))).toMatch(/بعد از/);
    expect(validateRule(rule({ kind: "WEEKLY", weekdays: 0 }))).toMatch(/روز هفته/);
    expect(validateRule(rule({ kind: "MONTHLY_DAY", monthDay: 32 }))).toMatch(/۳۱/);
    expect(validateRule(rule({ kind: "MONTHLY_WEEKDAY", monthWeek: 5, monthWeekday: 0 }))).toBeTruthy();
    expect(validateRule(rule({ startDate: "2026-12-01", endDate: "2026-11-01" }))).toMatch(/پایان تکرار/);
    expect(validateRule(rule({}))).toBeNull();
    expect(describeRule(rule({ kind: "WEEKLY", weekdays: 1 | 4 }))).toBe("هر هفته شنبه، دوشنبه، ۱۰:۰۰ تا ۱۲:۰۰");
    expect(describeRule(rule({ kind: "MONTHLY_WEEKDAY", monthWeek: -1, monthWeekday: 6, startMin: 0, endMin: 1440 }))).toBe("جمعه آخر هر ماه، تمام روز");
  });
});

// ---- Service level (test DB) ----

let seq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER") {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0915${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null } as const;
}
async function setup() {
  const admin = await mkUser("SUPER_ADMIN");
  const stylist = await mkUser("STYLIST");
  const other = await mkUser("STYLIST");
  const customer = await mkUser("CUSTOMER");
  await db.bookingSetting.create({ data: { id: "booking", slotStepMin: 30 } });
  const service = await db.service.create({ data: { name: "کوتاهی", slug: "cut-u", priceRials: 1000000n, durationMin: 60 } });
  await db.stylistService.create({ data: { stylistId: stylist.id, serviceId: service.id } });
  await booking.saveWeeklySchedule(stylist.id, Array.from({ length: 7 }, () => ({ working: [{ startMin: 540, endMin: 1020 }], breaks: [] })), admin);
  const item = (await booking.resolveItem({ serviceId: service.id }))!;
  return { admin, stylist, other, customer, service, item };
}
const dayAhead = (n: number) => addDays(tehranDate(new Date()), n);
const weekly = (date: string, startMin = 600, endMin = 720) => ({ ...rule({ kind: "WEEKLY", weekdays: 1 << ((new Date(`${date}T00:00:00Z`).getUTCDay() + 1) % 7), startMin, endMin }), note: "کلاس آموزشی" });
const hhmm = (ds: Date[]) => ds.map((d) => tehranMinutes(d));

describe("unavailability service", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("a weekly block removes those slots, and the booking transaction refuses them too", async () => {
    const { stylist, customer, service, item } = await setup();
    const date = dayAhead(3);
    await booking.addRecurringBlock(stylist.id, weekly(date), stylist);
    const slots = hhmm(await booking.getSlots(stylist.id, item, date));
    expect(slots).not.toContain(600);
    expect(slots).not.toContain(660);
    expect(slots).toContain(540); // 09:00–10:00 touches the block edge only
    expect(slots).toContain(720);
    await expect(booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: fromTehran(date, 630), customerNote: null }, customer)).rejects.toThrow(/آزاد نیست/);
    // Next week too, but not the day after.
    expect(hhmm(await booking.getSlots(stylist.id, item, addDays(date, 7)))).not.toContain(600);
    expect(hhmm(await booking.getSlots(stylist.id, item, addDays(date, 1)))).toContain(600);
  });

  it("start/end dates and one-off full days are respected", async () => {
    const { stylist, item, admin } = await setup();
    const date = dayAhead(3);
    await booking.addRecurringBlock(stylist.id, { ...rule({ startDate: addDays(date, 1), endDate: addDays(date, 1) }), note: null }, admin);
    expect(hhmm(await booking.getSlots(stylist.id, item, date))).toContain(600);
    expect(hhmm(await booking.getSlots(stylist.id, item, addDays(date, 1)))).not.toContain(600);
    await booking.addTimeOff(stylist.id, { startsAt: fromTehran(addDays(date, 2), 0), endsAt: fromTehran(addDays(date, 3), 0), reason: null }, stylist);
    expect(await booking.getSlots(stylist.id, item, addDays(date, 2))).toEqual([]);
  });

  it("overlap with active bookings: refused with the list until confirmed; nothing cancelled; admins notified", async () => {
    const { stylist, customer, service, admin } = await setup();
    const date = dayAhead(3);
    const b = await booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: fromTehran(date, 660), customerNote: null }, customer);
    const err = await booking.addRecurringBlock(stylist.id, weekly(date), stylist).catch((e) => e);
    expect(err).toBeInstanceOf(booking.ScheduleConflictError);
    expect((err as booking.ScheduleConflictError).conflicts).toHaveLength(1);
    expect((err as booking.ScheduleConflictError).conflicts[0]).toContain("کوتاهی");
    expect(await db.stylistRecurringBlock.count()).toBe(0);
    expect(await db.notification.count({ where: { type: "schedule.conflict" } })).toBe(0);

    await booking.addRecurringBlock(stylist.id, weekly(date), stylist, { confirmConflicts: true });
    expect(await db.stylistRecurringBlock.count()).toBe(1);
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PENDING_STYLIST_REVIEW");
    const n = await db.notification.findMany({ where: { type: "schedule.conflict" } });
    expect(n.map((x) => x.userId)).toEqual([admin.id]);
    expect(n[0].link).toBe(`/admin/schedules?stylist=${stylist.id}`);

    // Cancelled bookings and other days are not conflicts; one-off time off uses the same check.
    await booking.changeStatus(b.id, "CANCELLED", customer);
    await expect(booking.addTimeOff(stylist.id, { startsAt: fromTehran(date, 600), endsAt: fromTehran(date, 900), reason: null }, stylist)).resolves.toBeTruthy();
  });

  it("IDOR: another stylist cannot add to or delete someone else's blocks; admin can", async () => {
    const { stylist, other, admin } = await setup();
    const date = dayAhead(3);
    await expect(booking.addRecurringBlock(stylist.id, weekly(date), other)).rejects.toThrow(/اجازه/);
    const blk = await booking.addRecurringBlock(stylist.id, weekly(date), stylist);
    await expect(booking.removeRecurringBlock(blk.id, other)).rejects.toThrow(/اجازه/);
    expect(await db.stylistRecurringBlock.count()).toBe(1);
    const t = await booking.addTimeOff(stylist.id, { startsAt: fromTehran(date, 0), endsAt: fromTehran(date, 60), reason: null }, stylist);
    await expect(booking.removeTimeOff(t.id, other)).rejects.toThrow(/اجازه/);
    await booking.removeRecurringBlock(blk.id, admin);
    expect(await db.stylistRecurringBlock.count()).toBe(0);
  });

  it("concurrency: a booking and an unconfirmed block for the same time never both succeed", async () => {
    for (let round = 0; round < 6; round++) {
      await resetDb();
      const { stylist, customer, service } = await setup();
      const date = dayAhead(3);
      const [bk, blk] = await Promise.allSettled([
        booking.createBooking({ serviceId: service.id, stylistId: stylist.id, startsAt: fromTehran(date, 630), customerNote: null }, customer),
        booking.addRecurringBlock(stylist.id, weekly(date), stylist),
      ]);
      expect([bk.status, blk.status].filter((s) => s === "fulfilled")).toHaveLength(1);
      if (bk.status === "rejected") expect(String(bk.reason.message)).toMatch(/آزاد نیست/);
      if (blk.status === "rejected") expect(blk.reason).toBeInstanceOf(booking.ScheduleConflictError);
      expect((await db.booking.count()) + (await db.stylistRecurringBlock.count())).toBe(1);
    }
  });
});
