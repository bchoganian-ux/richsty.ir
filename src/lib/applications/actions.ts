"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { assertUser } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { UploadError } from "@/lib/uploads/validate";
import { TEAM_TAG } from "@/lib/cms/content-queries";
import { applicationFromForm, applicationNoteSchema, applicationSchema } from "./schema";
import * as svc from "./service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().regex(/^[a-z0-9]{10,40}$/);

function failure(e: unknown): FormState {
  if (e instanceof svc.ApplicationError || e instanceof UploadError) return { error: e.message };
  logger.error("application action failed", { error: e });
  return { error: FAILED };
}
async function reviewer() {
  const u = await assertUser(); // + reviewer check (admin or senior stylist) inside every service call
  const { ip } = await getRequestMeta();
  return { id: u.id, ip };
}
function refresh(id?: string) {
  for (const base of ["/admin/applications", "/stylist/senior/applications"]) {
    revalidatePath(base);
    if (id) revalidatePath(`${base}/${id}`);
  }
}

/** Public «همکاری با ما» form. Honeypot + per-IP and per-phone rate limits. */
export async function submitApplicationAction(_p: FormState, fd: FormData): Promise<FormState> {
  const SENT = "درخواست شما ثبت شد. پس از بررسی با شما تماس می‌گیریم.";
  if (String(fd.get("website") ?? "") !== "") return { success: SENT, at: Date.now() };
  const { ip } = await getRequestMeta();
  if (!(await rateLimit(`apply:ip:${ip ?? "unknown"}`, 3, 60 * 60 * 1000)).ok) return { error: "تعداد درخواست‌ها زیاد است. لطفاً بعداً دوباره تلاش کنید." };
  const parsed = applicationSchema.safeParse(applicationFromForm(fd));
  if (!parsed.success) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: fieldErrors(parsed.error.issues) };
  if (!(await rateLimit(`apply:phone:${parsed.data.phone}`, 2, 24 * 60 * 60 * 1000)).ok) return { error: "برای این شماره امروز درخواست ثبت شده است." };
  const photos = fd.getAll("photos").filter((v): v is File => v instanceof File && v.size > 0);
  try {
    await svc.createApplication(parsed.data, photos, ip);
  } catch (e) {
    if (e instanceof UploadError) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: { photos: e.message } };
    return failure(e);
  }
  refresh();
  return { success: SENT, at: Date.now() };
}

export async function setApplicationStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await reviewer();
  const id = idSchema.safeParse(fd.get("id"));
  const to = z.enum(["REVIEWING", "REJECTED"]).safeParse(fd.get("to"));
  const note = applicationNoteSchema.safeParse(String(fd.get("note") ?? ""));
  if (!id.success || !to.success) return { error: FAILED };
  if (!note.success) return { error: note.error.issues[0].message };
  try {
    await svc.setApplicationStatus(id.data, to.data, note.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh(id.data);
  return { success: to.data === "REJECTED" ? "درخواست رد شد." : "درخواست در حال بررسی است.", at: Date.now() };
}

/** Approve = create the STYLIST account. The temporary password is returned once (shown to the approver only). */
export async function approveApplicationAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await reviewer();
  const id = idSchema.safeParse(fd.get("id"));
  const note = applicationNoteSchema.safeParse(String(fd.get("note") ?? ""));
  if (!id.success) return { error: FAILED };
  if (!note.success) return { error: note.error.issues[0].message };
  try {
    const r = await svc.approveApplication(id.data, note.data, me);
    refresh(id.data);
    revalidatePath("/admin/users");
    return { success: "درخواست تأیید شد و حساب آرایشگر ساخته شد. رمز موقت را فقط همین یک بار می‌بینید؛ به آرایشگر بدهید (در اولین ورود باید عوضش کند).", secret: r.tempPassword, at: Date.now() };
  } catch (e) {
    return failure(e);
  }
}

export async function publishApplicationProfileAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await reviewer();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.publishApplicationProfile(id.data, me);
  } catch (e) {
    return failure(e);
  }
  updateTag(TEAM_TAG);
  refresh(id.data);
  revalidatePath("/team");
  return { success: "پروفایل در صفحه تیم منتشر شد.", at: Date.now() };
}
