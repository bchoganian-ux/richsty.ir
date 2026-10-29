const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/** ASCII digits -> Persian digits for display. */
export function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (d) => PERSIAN[Number(d)]);
}
