"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { UploadError } from "@/lib/uploads/validate";
import { CmsError } from "./service";
import { BADGES_TAG, HOME_TAG, PAGES_TAG, TEAM_TAG } from "./content-queries";
import {
  altSchema,
  badgeFromForm,
  badgeSchema,
  contactFromForm,
  contactSchema,
  fileFromForm,
  homeSectionFromForm,
  homeSectionSchema,
  newPageSchema,
  pageFromForm,
  pageSchema,
  systemPageSchema,
  teamMemberFromForm,
  teamMemberSchema,
} from "./content-schema";
import * as svc from "./content-service";
import { db } from "@/lib/db";

// Thin wrappers: role check first -> validate -> service -> clear cache.

const ADMIN = ["SUPER_ADMIN"] as const;
const FIX_ERRORS = "لطفاً خطاهای فرم را برطرف کنید.";
const FAILED = "ذخیره انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);
const dirSchema = z.enum(["up", "down"]);

async function actor() {
  const user = await assertRole(ADMIN);
  const { ip } = await getRequestMeta();
  return { id: user.id, ip };
}

function failure(e: unknown, fileField?: string): FormState {
  if (e instanceof UploadError) return { error: FIX_ERRORS, fieldErrors: fileField ? { [fileField]: e.message } : {} };
  if (e instanceof CmsError) return { error: e.message };
  logger.error("content action failed", { error: e });
  return { error: FAILED };
}

const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });

/** Optional image field + its alt text. Alt is required whenever a file is given. */
function readImage(fd: FormData, fileKey: string, altKey: string) {
  const file = fileFromForm(fd, fileKey);
  if (!file) return { image: null };
  const alt = altSchema.safeParse(fd.get(altKey) ?? "");
  if (!alt.success) return { error: { [altKey]: alt.error.issues[0].message } };
  return { image: { file, alt: alt.data } };
}
function readAlt(fd: FormData, key: string) {
  const v = String(fd.get(key) ?? "").trim();
  if (!v) return { alt: null };
  const alt = altSchema.safeParse(v);
  return alt.success ? { alt: alt.data } : { error: { [key]: alt.error.issues[0].message } };
}

// ---- Pages ----

export async function createPageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = newPageSchema.safeParse(pageFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  let id: string;
  try {
    id = (await svc.createPage(parsed.data, who)).id;
  } catch (e) {
    return failure(e);
  }
  updateTag(PAGES_TAG);
  redirect(`/admin/pages/${id}`);
}

export async function updatePageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  const existing = await db.page.findUnique({ where: { id: id.data }, select: { kind: true } });
  if (!existing) return { error: "این صفحه پیدا نشد." };
  const system = existing.kind === "ABOUT" || existing.kind === "CONTACT";
  const parsed = (system ? systemPageSchema : pageSchema).safeParse(pageFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await svc.updatePage(id.data, parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(PAGES_TAG);
  return ok("صفحه ذخیره شد.");
}

export async function deletePageAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return;
  try {
    await svc.deletePage(id.data, who);
  } catch (e) {
    if (e instanceof CmsError) return;
    throw e;
  }
  updateTag(PAGES_TAG);
  redirect("/admin/pages");
}

// ---- Home sections ----

export async function createHomeSectionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = homeSectionSchema.safeParse(homeSectionFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await svc.createHomeSection(parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(HOME_TAG);
  return ok("بخش اضافه شد.");
}

export async function updateHomeSectionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  const parsed = homeSectionSchema.safeParse(homeSectionFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await svc.updateHomeSection(id.data, parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(HOME_TAG);
  return ok("ذخیره شد.");
}

export async function deleteHomeSectionAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return;
  await svc.deleteHomeSection(id.data, who);
  updateTag(HOME_TAG);
}

export async function moveHomeSectionAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (!id.success || !dir.success) return;
  await svc.moveHomeSection(id.data, dir.data, who);
  updateTag(HOME_TAG);
}

// ---- Team ----

export async function createTeamMemberAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = teamMemberSchema.safeParse(teamMemberFromForm(fd));
  const img = readImage(fd, "photo", "photoAlt");
  if (!parsed.success || img.error)
    return { error: FIX_ERRORS, fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error.issues)), ...img.error } };
  try {
    await svc.createTeamMember(parsed.data, img.image ?? null, who);
  } catch (e) {
    return failure(e, "photo");
  }
  updateTag(TEAM_TAG);
  return ok("عضو تیم اضافه شد.");
}

export async function updateTeamMemberAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  const parsed = teamMemberSchema.safeParse(teamMemberFromForm(fd));
  const img = readImage(fd, "photo", "photoAlt");
  const alt = img.image ? { alt: null } : readAlt(fd, "photoAlt");
  if (!parsed.success || img.error || alt.error)
    return { error: FIX_ERRORS, fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error.issues)), ...img.error, ...alt.error } };
  try {
    await svc.updateTeamMember(id.data, parsed.data, { photo: img.image ?? null, removePhoto: fd.get("removePhoto") === "on", photoAlt: alt.alt ?? null }, who);
  } catch (e) {
    return failure(e, "photo");
  }
  updateTag(TEAM_TAG);
  return ok("ذخیره شد.");
}

export async function deleteTeamMemberAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return;
  await svc.deleteTeamMember(id.data, who);
  updateTag(TEAM_TAG);
}

export async function moveTeamMemberAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (!id.success || !dir.success) return;
  await svc.moveTeamMember(id.data, dir.data, who);
  updateTag(TEAM_TAG);
}

// ---- Trust badges ----

export async function createBadgeAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = badgeSchema.safeParse(badgeFromForm(fd));
  const img = readImage(fd, "image", "imageAlt");
  const missing: Record<string, string> = !img.error && !img.image ? { image: "تصویر نماد را انتخاب کنید." } : {};
  if (!parsed.success || img.error || !img.image)
    return { error: FIX_ERRORS, fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error.issues)), ...img.error, ...missing } };
  try {
    await svc.createBadge(parsed.data, img.image, who);
  } catch (e) {
    return failure(e, "image");
  }
  updateTag(BADGES_TAG);
  return ok("نماد اضافه شد.");
}

export async function updateBadgeAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  const parsed = badgeSchema.safeParse(badgeFromForm(fd));
  const img = readImage(fd, "image", "imageAlt");
  const alt = img.image ? { alt: null } : readAlt(fd, "imageAlt");
  if (!parsed.success || img.error || alt.error)
    return { error: FIX_ERRORS, fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error.issues)), ...img.error, ...alt.error } };
  try {
    await svc.updateBadge(id.data, parsed.data, { image: img.image ?? null, imageAlt: alt.alt ?? null }, who);
  } catch (e) {
    return failure(e, "image");
  }
  updateTag(BADGES_TAG);
  return ok("ذخیره شد.");
}

export async function deleteBadgeAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return;
  await svc.deleteBadge(id.data, who);
  updateTag(BADGES_TAG);
}

export async function moveBadgeAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (!id.success || !dir.success) return;
  await svc.moveBadge(id.data, dir.data, who);
  updateTag(BADGES_TAG);
}

// ---- Contact messages ----

export async function setMessageHandledAction(fd: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return;
  await svc.setMessageHandled(id.data, fd.get("handled") === "1", who);
  revalidatePath("/admin/messages");
}

const SENT = "پیام شما ثبت شد. به‌زودی با شما تماس می‌گیریم.";

/** Public contact form: honeypot + rate limit per IP; stores the message only (no email/SMS). */
export async function submitContactAction(_p: FormState, fd: FormData): Promise<FormState> {
  const values = contactFromForm(fd);
  // Bots fill the hidden "website" field: pretend success, store nothing.
  if (String(fd.get("website") ?? "") !== "") return ok(SENT);
  const { ip } = await getRequestMeta();
  if (!(await rateLimit(`contact:ip:${ip ?? "unknown"}`, 5, 60 * 60 * 1000)).ok)
    return { error: "تعداد پیام‌ها زیاد است. لطفاً بعداً دوباره تلاش کنید.", values };
  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues), values };
  try {
    await svc.createContactMessage(parsed.data, ip);
  } catch (e) {
    logger.error("contact message failed", { error: e });
    return { error: "ارسال پیام انجام نشد. دوباره تلاش کنید.", values };
  }
  return ok(SENT);
}
