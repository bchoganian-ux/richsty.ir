import { z } from "zod";
import { toAsciiDigits } from "@/lib/validation";
import { parseRials } from "@/lib/money";
import { CATEGORY_ICON_NAMES } from "./icons";

export const MIN_DURATION = 5;
export const MAX_DURATION = 600;
export const MAX_IMAGES = 6;

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const name = z.string().trim().min(2, "نام را وارد کنید.").max(120, "نام طولانی است.");
const bool = z.boolean();
const optionalId = z
  .string()
  .max(40)
  .transform((v) => (v === "" ? null : v));

export const catalogSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "نامک حداقل ۲ کاراکتر است.")
  .max(80, "نامک طولانی است.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "نامک فقط حروف انگلیسی کوچک، عدد و خط تیره (مثل men-haircut).");

/** Price in Rials: whole number ≥ 0 (Persian digits and thousands separators allowed). */
export const priceSchema = z.string().transform((v, ctx) => {
  const r = parseRials(v);
  if (r === null) {
    ctx.addIssue({ code: "custom", message: "قیمت باید عدد صحیح ۰ یا بیشتر (به ریال) باشد." });
    return z.NEVER;
  }
  return r;
});

const duration = z
  .string()
  .transform((v) => Number(toAsciiDigits(v).trim()))
  .pipe(z.number().int("مدت باید عدد صحیح (دقیقه) باشد.").min(MIN_DURATION, `مدت حداقل ${MIN_DURATION} دقیقه است.`).max(MAX_DURATION, `مدت حداکثر ${MAX_DURATION} دقیقه است.`));

/** Empty = not set yet (null). */
const optionalPrice = z
  .string()
  .transform((v) => (v.trim() === "" ? null : v))
  .pipe(z.union([z.null(), priceSchema]));

const optionalIcon = z
  .string()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.enum(CATEGORY_ICON_NAMES as [string, ...string[]], "آیکون نامعتبر است.")]));

const optionalDuration = z
  .string()
  .transform((v) => (v.trim() === "" ? null : v))
  .pipe(z.union([z.null(), duration]));

/** Stock: empty = unlimited, otherwise whole number ≥ 0. */
const stock = z
  .string()
  .transform((v) => toAsciiDigits(v).trim())
  .transform((v, ctx) => {
    if (v === "") return null;
    if (!/^\d{1,7}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "موجودی باید عدد صحیح ۰ یا بیشتر باشد (خالی = نامحدود)." });
      return z.NEVER;
    }
    return Number(v);
  });

export const serviceCategorySchema = z.object({
  name: z.string().trim().min(2, "نام را وارد کنید.").max(100, "نام طولانی است."),
  description: optionalText(500, "توضیح طولانی است."),
  icon: z.enum(CATEGORY_ICON_NAMES as [string, ...string[]], "آیکون نامعتبر است."),
  isActive: bool,
});
export type ServiceCategoryInput = z.infer<typeof serviceCategorySchema>;

export const serviceSchema = z.object({
  categoryId: optionalId,
  name,
  slug: catalogSlugSchema,
  description: optionalText(5000, "توضیح طولانی است."),
  icon: optionalIcon,
  priceRials: optionalPrice, // empty = not set yet: shown as «تعیین نشده», not bookable
  durationMin: optionalDuration,
  isActive: bool,
  isBookable: bool,
  isFeatured: bool,
});
export type ServiceInput = z.infer<typeof serviceSchema>;

export const packageSchema = z.object({
  name,
  slug: catalogSlugSchema,
  description: optionalText(5000, "توضیح طولانی است."),
  priceRials: priceSchema,
  durationMin: optionalDuration,
  isActive: bool,
  isBookable: bool,
  serviceIds: z.array(z.string().min(1).max(40)).min(1, "حداقل یک خدمت را انتخاب کنید.").max(20, "حداکثر ۲۰ خدمت."),
});
export type PackageInput = z.infer<typeof packageSchema>;

export const productCategorySchema = z.object({
  name: z.string().trim().min(2, "نام را وارد کنید.").max(100, "نام طولانی است."),
  description: optionalText(500, "توضیح طولانی است."),
  isActive: bool,
});
export type ProductCategoryInput = z.infer<typeof productCategorySchema>;

export const productSchema = z.object({
  categoryId: optionalId,
  name,
  slug: catalogSlugSchema,
  description: optionalText(5000, "توضیح طولانی است."),
  priceRials: priceSchema,
  stock,
  isActive: bool,
});
export type ProductInput = z.infer<typeof productSchema>;

// ---- FormData readers ----
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const on = (fd: FormData, k: string) => fd.get(k) === "on";
const text = (fd: FormData, k: string) => str(fd, k).replace(/\r\n/g, "\n");

export const serviceCategoryFromForm = (fd: FormData) => ({ name: str(fd, "name"), description: str(fd, "description"), icon: str(fd, "icon"), isActive: on(fd, "isActive") });
export const serviceFromForm = (fd: FormData) => ({
  categoryId: str(fd, "categoryId"),
  name: str(fd, "name"),
  slug: str(fd, "slug"),
  description: text(fd, "description"),
  icon: str(fd, "icon"),
  priceRials: str(fd, "priceRials"),
  durationMin: str(fd, "durationMin"),
  isActive: on(fd, "isActive"),
  isBookable: on(fd, "isBookable"),
  isFeatured: on(fd, "isFeatured"),
});
export const packageFromForm = (fd: FormData) => ({
  name: str(fd, "name"),
  slug: str(fd, "slug"),
  description: text(fd, "description"),
  priceRials: str(fd, "priceRials"),
  durationMin: str(fd, "durationMin"),
  isActive: on(fd, "isActive"),
  isBookable: on(fd, "isBookable"),
  serviceIds: [...new Set(fd.getAll("serviceIds").filter((v): v is string => typeof v === "string" && v !== ""))],
});
export const productCategoryFromForm = (fd: FormData) => ({ name: str(fd, "name"), description: str(fd, "description"), isActive: on(fd, "isActive") });
export const productFromForm = (fd: FormData) => ({
  categoryId: str(fd, "categoryId"),
  name: str(fd, "name"),
  slug: str(fd, "slug"),
  description: text(fd, "description"),
  priceRials: str(fd, "priceRials"),
  stock: str(fd, "stock"),
  isActive: on(fd, "isActive"),
});
