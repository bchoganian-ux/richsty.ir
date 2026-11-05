"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole, assertUser } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { dashboardPathFor } from "@/lib/auth/roles";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { CryptoConfigError } from "@/lib/auth/crypto";
import { confirmEnrollment, disableTwoFactor, startEnrollment, TwoFactorError } from "@/lib/auth/two-factor";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { passwordSchema } from "@/lib/validation";
import { profileFromForm, profileSchema, roleSchema, statusSchema, userCreateSchema, userEditSchema, userFromForm } from "./schema";
import { changeOwnPassword, changeRole, createUser, resetPassword, setStatus, softDeleteUser, updateOwnProfile, updateUser, UserAdminError, setSeniorStylist } from "./service";

const ADMIN = ["SUPER_ADMIN"] as const;
const FIX_ERRORS = "لطفاً خطاهای فرم را برطرف کنید.";
const FAILED = "انجام نشد. دوباره تلاش کنید.";
const TOO_MANY = "تعداد تلاش‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید.";
const idSchema = z.string().min(1).max(40);

async function adminActor() {
  const user = await assertRole(ADMIN);
  const { ip } = await getRequestMeta();
  return { id: user.id, ip };
}

function failure(e: unknown): FormState {
  if (e instanceof UserAdminError || e instanceof TwoFactorError) return { error: e.message };
  if (e instanceof CryptoConfigError) {
    logger.error("2FA key misconfigured", { error: e.message });
    return { error: "ورود دومرحله‌ای روی سرور پیکربندی نشده است (TOTP_ENCRYPTION_KEY)." };
  }
  logger.error("user action failed", { error: e });
  return { error: FAILED };
}

const done = (msg: string, extra: Partial<NonNullable<FormState>> = {}): FormState => ({ success: msg, at: Date.now(), ...extra });

function userPaths(id: string) {
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
}

// ---- Admin: user management ----

export async function createUserAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const raw = userFromForm(fd);
  const parsed = userCreateSchema.safeParse(raw);
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues), values: raw };
  try {
    const { user, tempPassword } = await createUser(parsed.data, who);
    revalidatePath("/admin/users");
    return done("حساب ساخته شد. رمز موقت را همین حالا به کاربر بدهید؛ دوباره نمایش داده نمی‌شود.", { secret: tempPassword, values: { id: user.id } });
  } catch (e) {
    return { ...failure(e), values: raw };
  }
}

export async function updateUserAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  const parsed = userEditSchema.safeParse(userFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await updateUser(id.data, parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  userPaths(id.data);
  return done("اطلاعات کاربر ذخیره شد.");
}

export async function changeRoleAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  const role = roleSchema.safeParse(fd.get("role"));
  if (!id.success || !role.success) return { error: FAILED };
  try {
    await changeRole(id.data, role.data, who);
  } catch (e) {
    return failure(e);
  }
  userPaths(id.data);
  return done("نقش کاربر تغییر کرد.");
}

export async function setSeniorAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  const on = fd.get("senior");
  if (!id.success || (on !== "on" && on !== "off")) return { error: FAILED };
  try {
    await setSeniorStylist(id.data, on === "on", who);
  } catch (e) {
    return failure(e);
  }
  userPaths(id.data);
  return done(on === "on" ? "این آرایشگر، آرایشگر ارشد شد." : "دسترسی آرایشگر ارشد برداشته شد.");
}

export async function setStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  const status = statusSchema.safeParse(fd.get("status"));
  if (!id.success || !status.success) return { error: FAILED };
  try {
    await setStatus(id.data, status.data, who);
  } catch (e) {
    return failure(e);
  }
  userPaths(id.data);
  return done(status.data === "ACTIVE" ? "حساب فعال شد." : "حساب غیرفعال شد و کاربر از همه دستگاه‌ها خارج شد.");
}

export async function deleteUserAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await softDeleteUser(id.data, who);
  } catch (e) {
    return failure(e);
  }
  userPaths(id.data);
  return done("کاربر حذف شد (حذف نرم؛ سوابق حفظ می‌شود).");
}

export async function resetPasswordAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    const temp = await resetPassword(id.data, who);
    userPaths(id.data);
    return done("رمز موقت ساخته شد و کاربر از همه دستگاه‌ها خارج شد. رمز را همین حالا به کاربر بدهید؛ دوباره نمایش داده نمی‌شود.", { secret: temp });
  } catch (e) {
    return failure(e);
  }
}

// ---- Self-service (any signed-in role) ----

export async function updateProfileAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await assertUser();
  const { ip } = await getRequestMeta();
  const parsed = profileSchema.safeParse(profileFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await updateOwnProfile(parsed.data, { id: user.id, ip });
  } catch (e) {
    return failure(e);
  }
  revalidatePath("/", "layout");
  return done("پروفایل ذخیره شد.");
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, "رمز فعلی را وارد کنید.").max(128), next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, { message: "تکرار رمز با رمز جدید یکی نیست.", path: ["confirm"] });

/** Works while a password change is pending (that is its purpose). Other sessions are logged out. */
export async function changePasswordAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await assertUser({ allowPendingPasswordChange: true });
  const { ip } = await getRequestMeta();
  if (!(await rateLimit(`password:user:${user.id}`, 5, 15 * 60 * 1000)).ok) return { error: TOO_MANY };
  const parsed = changePasswordSchema.safeParse({ current: String(fd.get("current") ?? ""), next: String(fd.get("next") ?? ""), confirm: String(fd.get("confirm") ?? "") });
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await changeOwnPassword(parsed.data.current, parsed.data.next, { id: user.id, ip, sessionToken: (await cookies()).get(SESSION_COOKIE)?.value });
  } catch (e) {
    return failure(e);
  }
  if (user.mustChangePassword) redirect(dashboardPathFor(user.role));
  return done("رمز عبور تغییر کرد. از دستگاه‌های دیگر خارج شدید.");
}

// ---- Admin 2FA enrollment (SUPER_ADMIN) ----

export async function startTwoFactorAction(): Promise<void> {
  const who = await adminActor();
  await startEnrollment(who);
  revalidatePath("/admin/security");
}

export async function confirmTwoFactorAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  if (!(await rateLimit(`2fa-setup:user:${who.id}`, 10, 15 * 60 * 1000)).ok) return { error: TOO_MANY };
  try {
    const codes = await confirmEnrollment(String(fd.get("code") ?? "").slice(0, 20), who);
    return done("ورود دومرحله‌ای فعال شد. کدهای بازیابی را همین حالا در جای امن ذخیره کنید؛ دوباره نمایش داده نمی‌شوند.", { secrets: codes });
  } catch (e) {
    return failure(e);
  }
}

export async function disableTwoFactorAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await adminActor();
  if (!(await rateLimit(`2fa-disable:user:${who.id}`, 5, 15 * 60 * 1000)).ok) return { error: TOO_MANY };
  try {
    await disableTwoFactor(String(fd.get("password") ?? "").slice(0, 128), String(fd.get("code") ?? "").slice(0, 40), who);
  } catch (e) {
    return failure(e);
  }
  revalidatePath("/admin/security");
  return done("ورود دومرحله‌ای غیرفعال شد.");
}
