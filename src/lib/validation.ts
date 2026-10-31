import { z } from "zod";

const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian/Arabic digits to ASCII. */
export function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (d) => {
    const p = PERSIAN.indexOf(d);
    return String(p >= 0 ? p : ARABIC.indexOf(d));
  });
}

/** Normalize an Iranian mobile number to 09xxxxxxxxx, or return null if invalid. */
export function normalizeIranMobile(input: string): string | null {
  let s = toAsciiDigits(input).replace(/[\s\-()]/g, "");
  if (s.startsWith("+98")) s = "0" + s.slice(3);
  else if (s.startsWith("0098")) s = "0" + s.slice(4);
  else if (s.startsWith("98") && s.length === 12) s = "0" + s.slice(2);
  else if (s.startsWith("9") && s.length === 10) s = "0" + s;
  return /^09\d{9}$/.test(s) ? s : null;
}

const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeIranMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "شماره موبایل معتبر نیست." });
      return z.NEVER;
    }
    return n;
  });

export const passwordSchema = z
  .string()
  .min(10, "رمز عبور باید حداقل ۱۰ کاراکتر باشد.")
  .max(128, "رمز عبور بیش از حد طولانی است.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "نام را کامل وارد کنید.").max(100, "نام بیش از حد طولانی است."),
  phone,
  password: passwordSchema,
});

export const loginSchema = z.object({
  phone,
  password: z.string().min(1, "رمز عبور را وارد کنید.").max(128),
});

/** Only allow same-site relative redirects (blocks open redirects like //evil.com). */
export function safeRedirectPath(input: unknown, fallback = "/dashboard"): string {
  if (typeof input !== "string") return fallback;
  // Browsers drop tabs/newlines and treat "\" like "/" in URLs, so "/<TAB>/evil.com" would become "//evil.com".
  if (input.length > 512 || !/^\/(?![/\\])[^\s\\\u0000-\u001f\u007f]*$/.test(input)) return fallback;
  return input;
}
