import { z } from "zod";
import { toAsciiDigits } from "@/lib/validation";

// Saturday-first week, as used in Iran.
export const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"] as const;

export const MENU_LOCATIONS = ["HEADER", "FOOTER"] as const;
export type MenuLocationName = (typeof MENU_LOCATIONS)[number];
export const MENU_LOCATION_LABELS: Record<MenuLocationName, string> = { HEADER: "منوی بالای سایت", FOOTER: "لینک‌های فوتر" };
export const MAX_MENU_ITEMS = 30;
export const MAX_SOCIAL_LINKS = 6;

// No whitespace or control characters anywhere in a link.
const NO_SPACE = /^[^\s\u0000-\u001f\u007f]+$/;

/** Site-internal path like "/about" or "/blog?page=2" (never "//host" or "/\host"). */
export function isSafeRelativePath(v: string): boolean {
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") && NO_SPACE.test(v);
}

/** Absolute https URL with a real host. */
export function isHttpsUrl(v: string): boolean {
  if (!NO_SPACE.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Menu links: internal path or https URL. Rejects javascript:, data:, http:, //host, etc. */
export function isSafeMenuHref(v: string): boolean {
  return isSafeRelativePath(v) || isHttpsUrl(v);
}

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

/** Optional Iranian phone (mobile 09… or landline 0xx…), 11 digits; Persian digits allowed. */
const optionalPhone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const s = toAsciiDigits(v).replace(/[\s\-()]/g, "").replace(/^\+98/, "0").replace(/^0098/, "0");
    if (!/^0\d{10}$/.test(s)) {
      ctx.addIssue({ code: "custom", message: "شماره تلفن باید ۱۱ رقم و با ۰ شروع شود (مثل 02112345678 یا 0912…)." });
      return z.NEVER;
    }
    return s;
  });

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "ساعت نامعتبر است.");

export const workingDaySchema = z
  .object({ day: z.number().int().min(0).max(6), closed: z.boolean(), open: time, close: time })
  .refine((d) => d.closed || d.open < d.close, { message: "ساعت پایان باید بعد از ساعت شروع باشد.", path: ["close"] });
export type WorkingDay = z.infer<typeof workingDaySchema>;

export const workingHoursSchema = z
  .array(workingDaySchema)
  .refine((a) => a.length === 0 || (a.length === 7 && a.every((d, i) => d.day === i)), "ساعات کاری باید برای هر هفت روز هفته باشد.");

export const socialLinkSchema = z.object({
  label: z.string().trim().min(1, "عنوان لینک را وارد کنید.").max(40, "عنوان لینک طولانی است."),
  url: z.string().trim().max(500, "آدرس طولانی است.").refine(isHttpsUrl, "آدرس باید با https:// شروع شود."),
});
export type SocialLink = z.infer<typeof socialLinkSchema>;

export const siteSettingsSchema = z.object({
  businessName: z.string().trim().min(2, "نام مجموعه را وارد کنید.").max(100, "نام طولانی است."),
  tagline: z.string().trim().min(2, "شعار کوتاه را وارد کنید.").max(200, "متن طولانی است."),
  phone: optionalPhone,
  email: z
    .string()
    .trim()
    .max(191)
    .transform((v) => (v === "" ? null : v.toLowerCase()))
    .refine((v) => v === null || z.email().safeParse(v).success, "ایمیل معتبر نیست."),
  address: optionalText(300, "آدرس طولانی است."),
  footerText: optionalText(1000, "متن فوتر طولانی است."),
  seoTitle: optionalText(70, "عنوان سئو حداکثر ۷۰ کاراکتر است."),
  seoDescription: optionalText(170, "توضیح سئو حداکثر ۱۷۰ کاراکتر است."),
  workingHours: workingHoursSchema,
  socialLinks: z.array(socialLinkSchema).max(MAX_SOCIAL_LINKS, "تعداد لینک‌ها زیاد است."),
});
export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;

export const menuItemSchema = z.object({
  location: z.enum(MENU_LOCATIONS, "محل منو نامعتبر است."),
  label: z.string().trim().min(1, "عنوان را وارد کنید.").max(60, "عنوان طولانی است."),
  href: z
    .string()
    .trim()
    .min(1, "آدرس لینک را وارد کنید.")
    .max(500, "آدرس طولانی است.")
    .refine(isSafeMenuHref, "آدرس باید مسیر داخلی (مثل /about) یا لینک https:// باشد."),
  isActive: z.boolean(),
  openInNewTab: z.boolean(),
});
export type MenuItemInput = z.infer<typeof menuItemSchema>;

/** Read the settings form (flat FormData) into the shape `siteSettingsSchema` expects. */
export function settingsFromForm(fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "");
  const hoursEnabled = fd.get("hoursEnabled") === "on";
  const workingHours = hoursEnabled
    ? WEEKDAYS.map((_, day) => ({ day, closed: fd.get(`hours.${day}.closed`) === "on", open: s(`hours.${day}.open`), close: s(`hours.${day}.close`) }))
    : [];
  const socialLinks: { label: string; url: string }[] = [];
  for (let i = 0; i < MAX_SOCIAL_LINKS; i++) {
    const label = s(`social.${i}.label`).trim();
    const url = s(`social.${i}.url`).trim();
    if (label || url) socialLinks.push({ label, url });
  }
  return {
    businessName: s("businessName"),
    tagline: s("tagline"),
    phone: s("phone"),
    email: s("email"),
    address: s("address"),
    footerText: s("footerText"),
    seoTitle: s("seoTitle"),
    seoDescription: s("seoDescription"),
    workingHours,
    socialLinks,
  };
}

export function menuItemFromForm(fd: FormData) {
  return {
    location: String(fd.get("location") ?? ""),
    label: String(fd.get("label") ?? ""),
    href: String(fd.get("href") ?? ""),
    isActive: fd.get("isActive") === "on",
    openInNewTab: fd.get("openInNewTab") === "on",
  };
}

/** Placeholder values used until the admin saves real settings. */
export const DEFAULT_SETTINGS = {
  businessName: "ریچ استایل",
  tagline: "سالن تخصصی آرایش و پیرایش",
  phone: null as string | null,
  email: null as string | null,
  address: null as string | null,
  footerText: "متن نمونه – از پنل مدیریت ویرایش کنید." as string | null,
  seoTitle: null as string | null,
  seoDescription: null as string | null,
  workingHours: [] as WorkingDay[],
  socialLinks: [] as SocialLink[],
};
export type SiteSettings = typeof DEFAULT_SETTINGS;
