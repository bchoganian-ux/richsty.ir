"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PORTFOLIO_TAG } from "@/lib/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { UploadError } from "@/lib/uploads/validate";
import { fileFromForm } from "@/lib/cms/content-schema";
import { toAsciiDigits } from "@/lib/validation";
import * as svc from "./service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);

async function who(roles: readonly ("SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER")[]) {
  const u = await assertRole(roles);
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip };
}
function failure(e: unknown): FormState {
  if (e instanceof UploadError) return { error: e.message };
  if (e instanceof svc.PortfolioError) return { error: e.message };
  logger.error("portfolio action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(PORTFOLIO_TAG); // cached public reads (src/lib/public-cache.ts)
};

// ---- Customer consent ----

export async function setConsentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  const parsed = z.object({ bookingId: idSchema, scope: z.enum(svc.CONSENT_SCOPES) }).safeParse({ bookingId: fd.get("bookingId"), scope: fd.get("scope") });
  if (!parsed.success) return { error: "یک گزینه را انتخاب کنید." };
  try {
    await svc.setConsent(parsed.data.bookingId, { scope: parsed.data.scope, allowFaceVisible: fd.get("allowFaceVisible") === "on" }, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("انتخاب شما ثبت شد.");
}

export async function withdrawConsentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  const id = idSchema.safeParse(fd.get("bookingId"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.withdrawConsent(id.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("اجازه انتشار لغو شد و عکس‌ها از سایت حذف شدند.");
}

// ---- Admin ----

export async function publishEntryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.publishEntry(id.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("منتشر شد.");
}

export async function unpublishEntryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.unpublishEntry(id.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("از سایت برداشته شد.");
}

export async function deleteEntryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.deleteEntry(id.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("حذف شد.");
}

export async function updateEntryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const parsed = z
    .object({
      id: idSchema,
      serviceName: z.string().trim().min(2, "نام خدمت را وارد کنید.").max(120),
      description: z.string().trim().max(1000).transform((v) => v || null),
      categoryId: z.string().max(40).transform((v) => v || null),
      sortOrder: z.coerce.number().int().min(0).max(100000),
    })
    .safeParse({ id: fd.get("id"), serviceName: fd.get("serviceName"), description: fd.get("description") ?? "", categoryId: fd.get("categoryId") ?? "", sortOrder: toAsciiDigits(String(fd.get("sortOrder") ?? "0")) || "0" });
  if (!parsed.success) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: fieldErrors(parsed.error.issues) };
  const { id, ...data } = parsed.data;
  try {
    await svc.updateEntry(id, data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("ذخیره شد.");
}

export async function createManualEntryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const parsed = z
    .object({
      serviceName: z.string().trim().min(2, "نام خدمت را وارد کنید.").max(120),
      categoryId: z.string().max(40).transform((v) => v || null),
      stylistId: z.string().max(40).transform((v) => v || null),
      description: z.string().trim().max(1000).transform((v) => v || null),
      declaration: z.string().trim().min(10, "توضیح رضایت مشتری را بنویسید (چه کسی، کی، به چه شکل)."),
    })
    .safeParse({ serviceName: fd.get("serviceName"), categoryId: fd.get("categoryId") ?? "", stylistId: fd.get("stylistId") ?? "", description: fd.get("description") ?? "", declaration: fd.get("declaration") ?? "" });
  const before = fileFromForm(fd, "before");
  const after = fileFromForm(fd, "after");
  const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error.issues);
  if (fd.get("consentConfirmed") !== "on") errs.consentConfirmed = "تأیید کنید که رضایت کتبی مشتری را دارید.";
  if (!before) errs.before = "عکس قبل را انتخاب کنید.";
  if (!after) errs.after = "عکس بعد را انتخاب کنید.";
  if (!parsed.success || Object.keys(errs).length) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: errs };
  let id: string;
  try {
    id = (await svc.createManualEntry({ ...parsed.data, before: before!, after: after! }, me)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/admin/portfolio?created=${id}`);
}

export async function savePortfolioSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  try {
    await svc.savePortfolioSettings({ autoPublish: fd.get("autoPublish") === "on", defaultDescription: String(fd.get("defaultDescription") ?? "").trim().slice(0, 500) || null }, me);
    const text = String(fd.get("consentText") ?? "").trim();
    const current = await svc.currentConsentText();
    if (text && text !== current.body) await svc.saveConsentText(text, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("تنظیمات ذخیره شد.");
}
