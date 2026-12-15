import { z } from "zod";
import { normalizeIranMobile } from "@/lib/validation";

export const SALON_GENDER_LABELS = {
  MEN: "آرایشگاه مردانه",
  WOMEN: "آرایشگاه زنانه",
} as const;

export const SALON_GENDER_SHORT = {
  MEN: "مردانه",
  WOMEN: "زنانه",
} as const;

export const SALON_STATUS_LABELS = {
  PENDING: "در انتظار تأیید",
  ACTIVE: "فعال",
  SUSPENDED: "معلق",
} as const;

export const PLAN_INTERVAL_LABELS = {
  WEEKLY: "هفتگی",
  MONTHLY: "ماهانه",
  YEARLY: "سالانه",
} as const;

export const PLAN_INTERVAL_DAYS = {
  WEEKLY: 7,
  MONTHLY: 30,
  YEARLY: 365,
} as const;

export const MASHHAD_NEIGHBORHOODS = [
  "بلوار سجاد",
  "بلوار وکیل‌آباد",
  "بلوار هاشمیه",
  "خیابان احمدآباد",
  "بلوار ملک‌آباد",
  "بلوار معلم",
  "کوهسنگی",
  "قاسم‌آباد",
  "بلوار پیروزی",
  "الهیه",
  "فرامرز عباسی",
  "سایر محله‌های مشهد",
] as const;

export function makeSlug(input: string, fallbackPrefix = "item"): string {
  const ascii = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (ascii.length >= 2) return ascii;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeIranMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "شماره موبایل معتبر نیست (مثال: ۰۹۱۵۱۲۳۴۵۶۷)." });
      return z.NEVER;
    }
    return n;
  });

export const registerSalonSchema = z.object({
  ownerName: z.string().trim().min(2, "نام مدیر سالن حداقل ۲ کاراکتر باشد.").max(100),
  ownerPhone: phoneSchema,
  password: z.string().min(8, "رمز عبور حداقل ۸ کاراکتر باشد.").max(100),
  salonName: z.string().trim().min(2, "نام آرایشگاه حداقل ۲ کاراکتر باشد.").max(120),
  gender: z.enum(["MEN", "WOMEN"]),
  neighborhood: z.string().trim().min(2, "محله مشهد را انتخاب کنید.").max(100),
  address: z.string().trim().min(5, "آدرس دقیق سالن را وارد کنید.").max(300),
  salonPhone: z.string().trim().max(15).optional().default(""),
  description: z.string().trim().max(1500).optional().default(""),
});

export const updateSalonProfileSchema = z.object({
  name: z.string().trim().min(2, "نام آرایشگاه حداقل ۲ کاراکتر باشد.").max(120),
  gender: z.enum(["MEN", "WOMEN"]),
  neighborhood: z.string().trim().min(2).max(100),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(15).optional().default(""),
  description: z.string().trim().max(1500).optional().default(""),
  defaultStylistCommissionPercent: z.coerce.number().int().min(0).max(100),
});

export const createSalonStylistSchema = z.object({
  name: z.string().trim().min(2, "نام آرایشگر حداقل ۲ کاراکتر باشد.").max(100),
  phone: phoneSchema,
  lineTitle: z.string().trim().min(2, "عنوان لاین یا تخصص را وارد کنید.").max(100),
  commissionPercent: z.coerce.number().int().min(0, "درصد بین ۰ تا ۱۰۰ باشد.").max(100, "درصد بین ۰ تا ۱۰۰ باشد."),
  bio: z.string().trim().max(600).optional().default(""),
  serviceIds: z.array(z.string()).default([]),
});

export const updateStylistCommissionSchema = z.object({
  stylistId: z.string().min(1),
  lineTitle: z.string().trim().min(2).max(100),
  commissionPercent: z.coerce.number().int().min(0).max(100),
});

export const createSalonServiceSchema = z.object({
  name: z.string().trim().min(2, "نام خدمت حداقل ۲ کاراکتر باشد.").max(120),
  categoryId: z.string().optional().default(""),
  priceToman: z.coerce.number().int().min(1000, "قیمت معتبر به تومان وارد کنید."),
  durationMin: z.coerce.number().int().min(10, "مدت زمان حداقل ۱۰ دقیقه باشد.").max(480),
  description: z.string().trim().max(1000).optional().default(""),
});

export const monetizationSettingsSchema = z.object({
  enableSubscriptions: z.boolean(),
  enablePlatformCommission: z.boolean(),
  platformCommissionPercent: z.coerce.number().int().min(0).max(100),
  salonCommissionPercent: z.coerce.number().int().min(0).max(100).nullable(),
});

export const subscriptionPlanSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "نام پلن الزامی است.").max(100),
  interval: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  priceToman: z.coerce.number().int().min(0, "قیمت باید ۰ یا بیشتر باشد."),
  maxStylists: z.union([z.literal(""), z.coerce.number().int().min(1).max(500)]).optional(),
  description: z.string().trim().max(500).optional().default(""),
  featuresText: z.string().trim().max(2000).optional().default(""),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
});
