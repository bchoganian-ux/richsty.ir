import { toPersianDigits } from "@/lib/format";

// Asia/Tehran has had a fixed UTC+03:30 offset since DST was abolished in 2022, so local times
// convert with plain arithmetic (no DST gaps or repeats). Datetimes are stored in UTC.

export const TEHRAN_OFFSET_MIN = 210;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** "YYYY-MM-DD" of the Tehran calendar day containing `d`. */
export function tehranDate(d: Date): string {
  return new Date(d.getTime() + TEHRAN_OFFSET_MIN * MIN).toISOString().slice(0, 10);
}

/** Minutes after Tehran midnight. */
export function tehranMinutes(d: Date): number {
  const t = new Date(d.getTime() + TEHRAN_OFFSET_MIN * MIN);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

export function isDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** UTC instant for a Tehran date + minutes after midnight. */
export function fromTehran(date: string, minutes: number): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + (minutes - TEHRAN_OFFSET_MIN) * MIN);
}

/** Weekday with Saturday = 0 … Friday = 6 (Iranian week, like WEEKDAYS). */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 1) % 7;
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** 570 -> "09:30" */
export function minutesToHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** "09:30" -> 570; "24:00" allowed as end of day; null when invalid. */
export function hhmmToMinutes(s: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && v <= 24 * 60 ? v : null;
}

/** Persian label for a Tehran date, e.g. "شنبه ۱۰ آبان". */
export function formatTehranDay(date: string): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** "۱۴:۳۰" in Tehran time. */
export function formatTehranTime(d: Date): string {
  return toPersianDigits(minutesToHHMM(tehranMinutes(d)));
}
