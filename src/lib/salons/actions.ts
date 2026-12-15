"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta, sessionCookieOptions } from "@/lib/auth/current-user";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import {
  registerSalonSchema,
  updateSalonProfileSchema,
  createSalonStylistSchema,
  updateStylistCommissionSchema,
  createSalonServiceSchema,
  monetizationSettingsSchema,
  subscriptionPlanSchema,
} from "./schema";
import {
  registerSalonWithOwner,
  updateSalonProfile,
  createSalonStylist,
  updateSalonStylistCommission,
  createSalonService,
  toggleSalonService,
  subscribeSalonToPlan,
  updateSalonAdmin,
  saveMonetizationSettings,
  upsertSubscriptionPlan,
  toggleSubscriptionPlan,
  SalonError,
} from "./service";
import type { SalonStatus } from "@/generated/prisma/enums";

export type ActionResult = { ok?: boolean; error?: string; tempPassword?: string; message?: string };

function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export async function registerSalonAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = registerSalonSchema.safeParse({
    ownerName: str(fd, "ownerName"),
    ownerPhone: str(fd, "ownerPhone"),
    password: str(fd, "password"),
    salonName: str(fd, "salonName"),
    gender: str(fd, "gender"),
    neighborhood: str(fd, "neighborhood"),
    address: str(fd, "address"),
    salonPhone: str(fd, "salonPhone"),
    description: str(fd, "description"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده معتبر نیست." };

  const meta = await getRequestMeta();
  try {
    const { owner } = await registerSalonWithOwner(parsed.data, meta.ip);
    const { token, expiresAt } = await createSession(owner.id, meta);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  } catch (e) {
    if (e instanceof SalonError) return { error: e.message };
    return { error: "خطا در ثبت سالن. لطفاً دوباره تلاش کنید." };
  }

  revalidatePath("/");
  revalidatePath("/salons");
  redirect("/salon");
}

export async function updateSalonProfileAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await assertRole(["SALON_OWNER"]);
  const parsed = updateSalonProfileSchema.safeParse({
    name: str(fd, "name"),
    gender: str(fd, "gender"),
    neighborhood: str(fd, "neighborhood"),
    address: str(fd, "address"),
    phone: str(fd, "phone"),
    description: str(fd, "description"),
    defaultStylistCommissionPercent: str(fd, "defaultStylistCommissionPercent"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    await updateSalonProfile(user.id, parsed.data, ip);
    revalidatePath("/salon");
    revalidatePath("/salon/settings");
    revalidatePath("/salons");
    revalidatePath("/");
    return { ok: true, message: "تنظیمات سالن با موفقیت ذخیره شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در ذخیره تنظیمات." };
  }
}

export async function createSalonStylistAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await assertRole(["SALON_OWNER"]);
  const serviceIds = fd.getAll("serviceIds").filter((x): x is string => typeof x === "string" && x.length > 0);
  const parsed = createSalonStylistSchema.safeParse({
    name: str(fd, "name"),
    phone: str(fd, "phone"),
    lineTitle: str(fd, "lineTitle"),
    commissionPercent: str(fd, "commissionPercent"),
    bio: str(fd, "bio"),
    serviceIds,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    const { tempPassword } = await createSalonStylist(user.id, parsed.data, ip);
    revalidatePath("/salon");
    revalidatePath("/salon/stylists");
    revalidatePath("/salons");
    revalidatePath("/team");
    return {
      ok: true,
      tempPassword,
      message: "آرایشگر زیرمجموعه با موفقیت ایجاد شد. رمز عبور موقت زیر را در اختیار او قرار دهید.",
    };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در ایجاد آرایشگر." };
  }
}

export async function updateStylistCommissionAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await assertRole(["SALON_OWNER"]);
  const parsed = updateStylistCommissionSchema.safeParse({
    stylistId: str(fd, "stylistId"),
    lineTitle: str(fd, "lineTitle"),
    commissionPercent: str(fd, "commissionPercent"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "مقادیر نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    await updateSalonStylistCommission(user.id, parsed.data, ip);
    revalidatePath("/salon/stylists");
    revalidatePath("/salons");
    return { ok: true, message: "درصد و عنوان لاین با موفقیت بروزرسانی شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در بروزرسانی." };
  }
}

export async function createSalonServiceAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await assertRole(["SALON_OWNER"]);
  const parsed = createSalonServiceSchema.safeParse({
    name: str(fd, "name"),
    categoryId: str(fd, "categoryId"),
    priceToman: str(fd, "priceToman"),
    durationMin: str(fd, "durationMin"),
    description: str(fd, "description"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات خدمت نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    await createSalonService(user.id, parsed.data, ip);
    revalidatePath("/salon/services");
    revalidatePath("/services");
    revalidatePath("/salons");
    return { ok: true, message: "خدمت جدید به لیست خدمات سالن اضافه شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در ثبت خدمت." };
  }
}

export async function toggleSalonServiceAction(fd: FormData) {
  const user = await assertRole(["SALON_OWNER"]);
  const serviceId = str(fd, "serviceId");
  const { ip } = await getRequestMeta();
  await toggleSalonService(user.id, serviceId, ip);
  revalidatePath("/salon/services");
  revalidatePath("/services");
}

export async function subscribeSalonPlanAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await assertRole(["SALON_OWNER"]);
  const planId = str(fd, "planId");
  const { ip } = await getRequestMeta();
  try {
    await subscribeSalonToPlan(user.id, planId, ip);
    revalidatePath("/salon");
    revalidatePath("/salon/subscription");
    return { ok: true, message: "پلن اشتراک با موفقیت برای سالن شما فعال شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در فعال‌سازی اشتراک." };
  }
}

// ---- Super Admin Actions ----

export async function updateSalonAdminAction(fd: FormData) {
  const admin = await assertRole(["SUPER_ADMIN"]);
  const salonId = str(fd, "salonId");
  const status = str(fd, "status") as SalonStatus;
  const isFeatured = fd.get("isFeatured") === "on";
  const rawPct = str(fd, "platformCommissionPercent").trim();
  const platformCommissionPercent = rawPct === "" ? null : Number(rawPct);

  const { ip } = await getRequestMeta();
  await updateSalonAdmin(admin.id, salonId, { status, isFeatured, platformCommissionPercent }, ip);
  revalidatePath("/admin/salons");
  revalidatePath("/salons");
  revalidatePath("/");
}

export async function saveMonetizationSettingsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const admin = await assertRole(["SUPER_ADMIN"]);
  const rawSalonPct = str(fd, "salonCommissionPercent").trim();
  const parsed = monetizationSettingsSchema.safeParse({
    enableSubscriptions: fd.get("enableSubscriptions") === "on",
    enablePlatformCommission: fd.get("enablePlatformCommission") === "on",
    platformCommissionPercent: str(fd, "platformCommissionPercent"),
    salonCommissionPercent: rawSalonPct === "" ? null : Number(rawSalonPct),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "تنظیمات نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    await saveMonetizationSettings(admin.id, parsed.data, ip);
    revalidatePath("/admin/monetization");
    revalidatePath("/salon");
    revalidatePath("/salon/subscription");
    revalidatePath("/");
    return { ok: true, message: "تنظیمات درآمدزایی (پلن اشتراک و درصد پلتفرم) ذخیره شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در ذخیره تنظیمات." };
  }
}

export async function upsertSubscriptionPlanAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const admin = await assertRole(["SUPER_ADMIN"]);
  const parsed = subscriptionPlanSchema.safeParse({
    id: str(fd, "id") || undefined,
    name: str(fd, "name"),
    interval: str(fd, "interval"),
    priceToman: str(fd, "priceToman"),
    maxStylists: str(fd, "maxStylists"),
    description: str(fd, "description"),
    featuresText: str(fd, "featuresText"),
    isActive: fd.get("isActive") === "on",
    isFeatured: fd.get("isFeatured") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات پلن نامعتبر است." };

  const { ip } = await getRequestMeta();
  try {
    await upsertSubscriptionPlan(admin.id, parsed.data, ip);
    revalidatePath("/admin/monetization");
    revalidatePath("/salon/subscription");
    revalidatePath("/register-salon");
    revalidatePath("/");
    return { ok: true, message: "پلن اشتراک با موفقیت ذخیره شد." };
  } catch (e) {
    return { error: e instanceof SalonError ? e.message : "خطا در ذخیره پلن." };
  }
}

export async function toggleSubscriptionPlanAction(fd: FormData) {
  const admin = await assertRole(["SUPER_ADMIN"]);
  const planId = str(fd, "planId");
  const { ip } = await getRequestMeta();
  await toggleSubscriptionPlan(admin.id, planId, ip);
  revalidatePath("/admin/monetization");
  revalidatePath("/salon/subscription");
  revalidatePath("/");
}
