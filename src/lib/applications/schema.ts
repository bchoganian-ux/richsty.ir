import { z } from "zod";
import { normalizeIranMobile, toAsciiDigits } from "@/lib/validation";

export const APPLICATION_STATUSES = ["NEW", "REVIEWING", "APPROVED", "REJECTED"] as const;
export type ApplicationStatusName = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatusName, string> = { NEW: "جدید", REVIEWING: "در حال بررسی", APPROVED: "تأییدشده", REJECTED: "ردشده" };

export const MAX_APPLICATION_PHOTOS = 3;
/** All photos of one request together (server actions accept at most 6 MB per request). */
export const MAX_APPLICATION_PHOTO_BYTES = 5 * 1024 * 1024;
export const APPLICATIONS_PAGE_SIZE = 20;

export const applicationSchema = z.object({
  name: z.string().trim().min(3, "نام و نام خانوادگی را کامل وارد کنید.").max(100, "نام طولانی است."),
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
  serviceIds: z.array(z.string().min(1).max(40)).min(1, "حداقل یک تخصص را انتخاب کنید.").max(30),
  yearsExperience: z
    .string()
    .transform((v) => Number(toAsciiDigits(v).trim()))
    .pipe(z.number().int("سابقه را به سال (عدد صحیح) وارد کنید.").min(0, "سابقه نمی‌تواند منفی باشد.").max(60, "سابقه حداکثر ۶۰ سال.")),
  description: z.string().trim().min(20, "حداقل چند جمله درباره مدارک و سوابق خود بنویسید.").max(2000, "توضیح حداکثر ۲۰۰۰ نویسه."),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;

export const applicationFromForm = (fd: FormData) => ({
  name: String(fd.get("name") ?? ""),
  phone: String(fd.get("phone") ?? ""),
  serviceIds: [...new Set(fd.getAll("serviceIds").filter((v): v is string => typeof v === "string" && v !== ""))],
  yearsExperience: String(fd.get("yearsExperience") ?? ""),
  description: String(fd.get("description") ?? "").replace(/\r\n/g, "\n"),
});

export const applicationNoteSchema = z
  .string()
  .trim()
  .max(1000, "یادداشت حداکثر ۱۰۰۰ نویسه.")
  .transform((v) => (v === "" ? null : v));

export const applicationQuerySchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
