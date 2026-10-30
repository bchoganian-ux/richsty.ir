import { toAsciiDigits } from "@/lib/validation";
import { toPersianDigits } from "@/lib/format";

// Money is always an integer number of Rials (BigInt in the DB). Never floats.

export type PriceUnitName = "RIAL" | "TOMAN";
export const MAX_PRICE_RIALS = 1_000_000_000_000n; // 1e12 Rials, a sanity cap

/** "۱٬۲۵۰٬۰۰۰", "1,250,000" or "1250000" -> 1250000n; null when not a whole non-negative number. */
export function parseRials(input: string): bigint | null {
  const s = toAsciiDigits(input).replace(/[\s,٬،_]/g, "");
  if (!/^\d{1,13}$/.test(s)) return null;
  const v = BigInt(s);
  return v <= MAX_PRICE_RIALS ? v : null;
}

function group(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
}

/** Display a Rial amount in Rial or Toman (1 Toman = 10 Rials), Persian digits with thousands separators. */
export function formatMoney(rials: bigint | string | number, unit: PriceUnitName = "RIAL"): string {
  const r = BigInt(rials);
  const neg = r < 0n;
  const abs = neg ? -r : r;
  let text: string;
  if (unit === "TOMAN") {
    const whole = abs / 10n;
    const rest = abs % 10n;
    text = `${group(whole.toString())}${rest ? `٫${rest}` : ""} تومان`;
  } else {
    text = `${group(abs.toString())} ریال`;
  }
  return toPersianDigits(`${neg ? "-" : ""}${text}`);
}

/** Minutes -> "۱ ساعت و ۳۰ دقیقه". */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const parts = [h ? `${h} ساعت` : "", m ? `${m} دقیقه` : ""].filter(Boolean);
  return toPersianDigits(parts.join(" و ") || "۰ دقیقه");
}
