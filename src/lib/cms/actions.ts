"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { menuItemFromForm, menuItemSchema, settingsFromForm, siteSettingsSchema } from "./schema";
import { CmsError, createMenuItem, deleteMenuItem, moveMenuItem, saveSiteSettings, updateMenuItem } from "./service";
import { MENUS_TAG, SETTINGS_TAG } from "./queries";

// Thin wrappers: role check -> validate -> service -> clear cache. Every action checks the role itself.

const ADMIN = ["SUPER_ADMIN"] as const;
const FIX_ERRORS = "لطفاً خطاهای فرم را برطرف کنید.";
const FAILED = "ذخیره انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);

async function actor() {
  const user = await assertRole(ADMIN);
  const { ip } = await getRequestMeta();
  return { id: user.id, ip };
}

function failure(e: unknown): FormState {
  if (e instanceof CmsError) return { error: e.message };
  logger.error("cms action failed", { error: e });
  return { error: FAILED };
}

export async function updateSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = siteSettingsSchema.safeParse(settingsFromForm(formData));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues, { workingHours: "hours", socialLinks: "social" }) };
  try {
    await saveSiteSettings(parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(SETTINGS_TAG);
  return { success: "تنظیمات ذخیره شد.", at: Date.now() };
}

export async function createMenuItemAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = menuItemSchema.safeParse(menuItemFromForm(formData));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await createMenuItem(parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(MENUS_TAG);
  return { success: "لینک اضافه شد.", at: Date.now() };
}

export async function updateMenuItemAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const who = await actor();
  const id = idSchema.safeParse(formData.get("id"));
  const parsed = menuItemSchema.safeParse(menuItemFromForm(formData));
  if (!id.success) return { error: FAILED };
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await updateMenuItem(id.data, parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  updateTag(MENUS_TAG);
  return { success: "ذخیره شد.", at: Date.now() };
}

export async function deleteMenuItemAction(formData: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  await deleteMenuItem(id.data, who);
  updateTag(MENUS_TAG);
}

export async function moveMenuItemAction(formData: FormData): Promise<void> {
  const who = await actor();
  const id = idSchema.safeParse(formData.get("id"));
  const dir = z.enum(["up", "down"]).safeParse(formData.get("direction"));
  if (!id.success || !dir.success) return;
  await moveMenuItem(id.data, dir.data, who);
  updateTag(MENUS_TAG);
}
