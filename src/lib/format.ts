const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/** ASCII digits -> Persian digits for display. */
export function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (d) => PERSIAN[Number(d)]);
}

/** Jalali date + time in Tehran time, Persian digits (e.g. "۸ آبان ۱۴۰۵، ۱۴:۳۰"). */
export function formatJalaliDateTime(d: Date): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(d);
}
