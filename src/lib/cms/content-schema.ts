import { z } from "zod";
import { normalizeIranMobile } from "@/lib/validation";
import { isHttpsUrl, isSafeMenuHref } from "./schema";

// Validation for Phase 2B content: pages, home sections, team, badges, contact form.

export const PAGE_KINDS = ["ABOUT", "CONTACT", "LEGAL", "CUSTOM"] as const;
export type PageKindName = (typeof PAGE_KINDS)[number];
export const PAGE_KIND_LABELS: Record<PageKindName, string> = { ABOUT: "درباره ما", CONTACT: "تماس با ما", LEGAL: "قوانین و مقررات", CUSTOM: "صفحه دلخواه" };
/** Pages with a fixed slug and route; they cannot be deleted or renamed. */
export const SYSTEM_PAGES = { ABOUT: "about", CONTACT: "contact" } as const;

export const HOME_SECTION_TYPES = ["HERO", "INTRO", "SERVICES_PLACEHOLDER", "TEAM", "CTA", "CONTACT", "PORTFOLIO", "LATEST_POSTS"] as const;
export type HomeSectionTypeName = (typeof HOME_SECTION_TYPES)[number];
export const HOME_SECTION_LABELS: Record<HomeSectionTypeName, string> = {
  HERO: "بخش اصلی (بالای صفحه)",
  INTRO: "معرفی",
  SERVICES_PLACEHOLDER: "خدمات (دسته‌ها و خدمات ویژه)",
  TEAM: "تیم ما",
  CTA: "دعوت به اقدام",
  CONTACT: "اطلاعات تماس",
  PORTFOLIO: "نمونه‌کارها (اسلایدر)",
  LATEST_POSTS: "آخرین مطالب وبلاگ",
};

export const MAX_PAGE_BODY = 20000;
export const MAX_HOME_SECTIONS = 20;
export const MAX_TEAM_MEMBERS = 50;
export const MAX_BADGES = 12;
export const MAX_SPECIALTIES = 10;

/** Paths used by the app itself; custom pages live under /p/ but these stay reserved for clarity. */
export const RESERVED_SLUGS = ["about", "contact", "team", "admin", "account", "stylist", "dashboard", "login", "register", "media", "api", "p", "sitemap", "robots"];

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const bool = z.boolean();

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "نامک حداقل ۲ کاراکتر است.")
  .max(80, "نامک طولانی است.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "نامک فقط حروف انگلیسی کوچک، عدد و خط تیره (مثل terms-of-use).")
  .refine((s) => !RESERVED_SLUGS.includes(s), "این نامک رزرو شده است.");

export const pageSchema = z.object({
  title: z.string().trim().min(2, "عنوان را وارد کنید.").max(120, "عنوان طولانی است."),
  slug: slugSchema,
  kind: z.enum(["LEGAL", "CUSTOM"], "نوع صفحه نامعتبر است."),
  body: z.string().max(MAX_PAGE_BODY, "متن صفحه طولانی است."),
  isPublished: bool,
  seoTitle: optionalText(70, "عنوان سئو حداکثر ۷۰ کاراکتر است."),
  seoDescription: optionalText(170, "توضیح سئو حداکثر ۱۷۰ کاراکتر است."),
});
export type PageInput = z.infer<typeof pageSchema>;
/** System pages (about/contact): slug and kind are fixed. */
export const systemPageSchema = pageSchema.omit({ slug: true, kind: true });
export const newPageSchema = pageSchema.pick({ title: true, slug: true, kind: true });

const optionalHref = z
  .string()
  .trim()
  .max(500, "آدرس طولانی است.")
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || isSafeMenuHref(v), "آدرس باید مسیر داخلی (مثل /about) یا لینک https:// باشد.");

const optionalHttps = z
  .string()
  .trim()
  .max(500, "آدرس طولانی است.")
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || isHttpsUrl(v), "آدرس باید با https:// شروع شود.");

export const homeSectionSchema = z
  .object({
    type: z.enum(HOME_SECTION_TYPES, "نوع بخش نامعتبر است."),
    title: z.string().trim().min(1, "عنوان را وارد کنید.").max(120, "عنوان طولانی است."),
    subtitle: optionalText(200, "زیرعنوان طولانی است."),
    body: optionalText(5000, "متن طولانی است."),
    ctaLabel: optionalText(40, "متن دکمه طولانی است."),
    ctaHref: optionalHref,
    isActive: bool,
  })
  .refine((s) => (s.ctaLabel === null) === (s.ctaHref === null), { message: "متن و آدرس دکمه را با هم وارد کنید (یا هر دو را خالی بگذارید).", path: ["ctaHref"] });
export type HomeSectionInput = z.infer<typeof homeSectionSchema>;

export const teamMemberSchema = z.object({
  displayName: z.string().trim().min(2, "نام را وارد کنید.").max(100, "نام طولانی است."),
  title: optionalText(100, "سمت طولانی است."),
  bio: optionalText(2000, "معرفی طولانی است."),
  specialties: z.array(z.string().trim().min(1).max(40, "هر تخصص حداکثر ۴۰ کاراکتر است.")).max(MAX_SPECIALTIES, `حداکثر ${MAX_SPECIALTIES} تخصص.`),
  userId: z
    .string()
    .max(40)
    .transform((v) => (v === "" ? null : v)),
  isPublished: bool,
});
export type TeamMemberInput = z.infer<typeof teamMemberSchema>;

export const badgeSchema = z.object({
  title: z.string().trim().min(2, "عنوان را وارد کنید.").max(100, "عنوان طولانی است."),
  linkUrl: optionalHttps,
  isPublished: bool,
});
export type BadgeInput = z.infer<typeof badgeSchema>;

export const altSchema = z.string().trim().min(2, "متن جایگزین تصویر (alt) را وارد کنید.").max(150, "متن جایگزین طولانی است.");

export const contactSchema = z.object({
  name: z.string().trim().min(2, "نام را وارد کنید.").max(100, "نام طولانی است."),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = normalizeIranMobile(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "شماره موبایل معتبر نیست." });
        return z.NEVER;
      }
      return n;
    }),
  message: z.string().trim().min(10, "پیام حداقل ۱۰ کاراکتر است.").max(2000, "پیام حداکثر ۲۰۰۰ کاراکتر است."),
});
export type ContactInput = z.infer<typeof contactSchema>;

// ---- FormData readers ----
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const on = (fd: FormData, k: string) => fd.get(k) === "on";

export function pageFromForm(fd: FormData) {
  return {
    title: str(fd, "title"),
    slug: str(fd, "slug"),
    kind: str(fd, "kind"),
    body: str(fd, "body").replace(/\r\n/g, "\n"),
    isPublished: on(fd, "isPublished"),
    seoTitle: str(fd, "seoTitle"),
    seoDescription: str(fd, "seoDescription"),
  };
}

export function homeSectionFromForm(fd: FormData) {
  return {
    type: str(fd, "type"),
    title: str(fd, "title"),
    subtitle: str(fd, "subtitle"),
    body: str(fd, "body").replace(/\r\n/g, "\n"),
    ctaLabel: str(fd, "ctaLabel"),
    ctaHref: str(fd, "ctaHref"),
    isActive: on(fd, "isActive"),
  };
}

/** Specialties are typed comma-separated (Persian "،" or ","). */
export function splitList(v: string) {
  return v
    .split(/[،,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function teamMemberFromForm(fd: FormData) {
  return {
    displayName: str(fd, "displayName"),
    title: str(fd, "title"),
    bio: str(fd, "bio").replace(/\r\n/g, "\n"),
    specialties: splitList(str(fd, "specialties")),
    userId: str(fd, "userId"),
    isPublished: on(fd, "isPublished"),
  };
}

export function badgeFromForm(fd: FormData) {
  return { title: str(fd, "title"), linkUrl: str(fd, "linkUrl"), isPublished: on(fd, "isPublished") };
}

export function contactFromForm(fd: FormData) {
  return { name: str(fd, "name"), phone: str(fd, "phone"), message: str(fd, "message").replace(/\r\n/g, "\n") };
}

/** Uploaded file from a form field, or null when the field was left empty. */
export function fileFromForm(fd: FormData, k: string): File | null {
  const v = fd.get(k);
  return v instanceof File && v.size > 0 ? v : null;
}
