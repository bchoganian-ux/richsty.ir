import { addDays, fromTehran, weekdayOf } from "./time";

// Pure recurrence rules for stylist unavailability (no I/O, unit-tested).
// Dates are Tehran calendar days as Gregorian "YYYY-MM-DD" (like the rest of booking); monthly rules
// follow the Jalali calendar, because that is the calendar the salon and its customers use.

export type RecurrenceKindName = "DAILY" | "WEEKLY" | "MONTHLY_DAY" | "MONTHLY_WEEKDAY";
export type RecurringRule = {
  kind: RecurrenceKindName;
  startMin: number; // minutes after Tehran midnight
  endMin: number; // up to 1440; 0–1440 = the whole day
  weekdays: number; // WEEKLY: bit n = weekday n (Saturday = 0)
  monthDay: number | null; // MONTHLY_DAY: 1–31
  monthWeek: number | null; // MONTHLY_WEEKDAY: 1–4 or -1 (last)
  monthWeekday: number | null; // MONTHLY_WEEKDAY: 0–6
  startDate: string | null; // inclusive
  endDate: string | null; // inclusive
};
export type Interval = { start: Date; end: Date };

const jalaliFmt = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
const jalaliCache = new Map<string, { y: number; m: number; d: number }>();

/** Jalali year/month/day of a Gregorian "YYYY-MM-DD". */
export function jalaliParts(date: string) {
  let v = jalaliCache.get(date);
  if (!v) {
    const parts = jalaliFmt.formatToParts(new Date(`${date}T12:00:00Z`));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    v = { y: get("year"), m: get("month"), d: get("day") };
    if (jalaliCache.size > 5000) jalaliCache.clear();
    jalaliCache.set(date, v);
  }
  return v;
}

/** Does the rule apply on this Tehran date? */
export function ruleMatches(r: RecurringRule, date: string): boolean {
  if (r.startDate && date < r.startDate) return false;
  if (r.endDate && date > r.endDate) return false;
  switch (r.kind) {
    case "DAILY":
      return true;
    case "WEEKLY":
      return (r.weekdays & (1 << weekdayOf(date))) !== 0;
    case "MONTHLY_DAY":
      return jalaliParts(date).d === r.monthDay; // months without that day (e.g. 31 in Mehr) are skipped
    case "MONTHLY_WEEKDAY": {
      if (weekdayOf(date) !== r.monthWeekday) return false;
      const { m, d } = jalaliParts(date);
      if (r.monthWeek === -1) return jalaliParts(addDays(date, 7)).m !== m; // no same weekday later this month
      return Math.ceil(d / 7) === r.monthWeek;
    }
  }
}

/** The rule's blocked interval on one date (UTC), or null. */
export function occurrenceOn(r: RecurringRule, date: string): Interval | null {
  return ruleMatches(r, date) ? { start: fromTehran(date, r.startMin), end: fromTehran(date, r.endMin) } : null;
}

/** All occurrences touching the Tehran dates [fromDate, toDate] (inclusive). Capped to keep requests cheap. */
export function expandRule(r: RecurringRule, fromDate: string, toDate: string, maxDays = 800): Interval[] {
  const out: Interval[] = [];
  let d = r.startDate && r.startDate > fromDate ? r.startDate : fromDate;
  const last = r.endDate && r.endDate < toDate ? r.endDate : toDate;
  for (let i = 0; d <= last && i < maxDays; i++, d = addDays(d, 1)) {
    const o = occurrenceOn(r, d);
    if (o) out.push(o);
  }
  return out;
}

export const intervalsOverlap = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/** Does the rule block any part of [start, end)? (A booking never spans more than a couple of days.) */
export function ruleOverlaps(r: RecurringRule, iv: Interval, tehranDateOf: (d: Date) => string): boolean {
  const from = addDays(tehranDateOf(iv.start), -1);
  const to = tehranDateOf(new Date(iv.end.getTime() - 1));
  return expandRule(r, from, to, 400).some((o) => intervalsOverlap(o, iv));
}

/** Validation message for a rule, or null when it is valid. */
export function validateRule(r: RecurringRule): string | null {
  if (!Number.isInteger(r.startMin) || !Number.isInteger(r.endMin) || r.startMin < 0 || r.endMin > 1440 || r.startMin >= r.endMin) return "ساعت پایان باید بعد از ساعت شروع و در همان روز باشد.";
  if (r.startDate && r.endDate && r.endDate < r.startDate) return "تاریخ پایان تکرار باید بعد از تاریخ شروع باشد.";
  if (r.kind === "WEEKLY" && (!Number.isInteger(r.weekdays) || r.weekdays <= 0 || r.weekdays > 127)) return "حداقل یک روز هفته را انتخاب کنید.";
  if (r.kind === "MONTHLY_DAY" && !(Number.isInteger(r.monthDay) && r.monthDay! >= 1 && r.monthDay! <= 31)) return "روز ماه باید بین ۱ تا ۳۱ باشد.";
  if (r.kind === "MONTHLY_WEEKDAY") {
    if (!(r.monthWeek === -1 || (Number.isInteger(r.monthWeek) && r.monthWeek! >= 1 && r.monthWeek! <= 4))) return "هفته ماه را انتخاب کنید.";
    if (!(Number.isInteger(r.monthWeekday) && r.monthWeekday! >= 0 && r.monthWeekday! <= 6)) return "روز هفته را انتخاب کنید.";
  }
  return null;
}

const WEEKDAY_NAMES = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const ORDINALS: Record<number, string> = { 1: "اول", 2: "دوم", 3: "سوم", 4: "چهارم", [-1]: "آخر" };
const fa = (s: string | number) => String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const hhmm = (m: number) => fa(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);

/** Persian description, e.g. "هر هفته شنبه و دوشنبه، ۱۴:۰۰ تا ۱۶:۰۰". */
export function describeRule(r: RecurringRule): string {
  const when =
    r.kind === "DAILY"
      ? "هر روز"
      : r.kind === "WEEKLY"
        ? `هر هفته ${WEEKDAY_NAMES.filter((_, i) => r.weekdays & (1 << i)).join("، ")}`
        : r.kind === "MONTHLY_DAY"
          ? `هر ماه روز ${fa(r.monthDay ?? 0)}`
          : `${WEEKDAY_NAMES[r.monthWeekday ?? 0]} ${ORDINALS[r.monthWeek ?? 1]} هر ماه`;
  const time = r.startMin === 0 && r.endMin === 1440 ? "تمام روز" : `${hhmm(r.startMin)} تا ${hhmm(r.endMin)}`;
  return `${when}، ${time}`;
}
