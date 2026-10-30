"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { audit } from "@/lib/audit";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { fieldErrors, type FormState } from "@/lib/form";
import { loginSchema, registerSchema, safeRedirectPath } from "@/lib/validation";
import { fakeVerify, hashPassword, verifyPassword } from "./password";
import { SESSION_COOKIE, createSession, invalidateSession } from "./session";
import { CHALLENGE_COOKIE, CHALLENGE_TTL_MS, createLoginChallenge, deleteLoginChallenge, failLoginChallenge, findLoginChallenge, verifySecondFactor } from "./two-factor";
import { CHANGE_PASSWORD_PATH } from "./guard";
import { getRequestMeta, sessionCookieOptions } from "./current-user";
import { dashboardPathFor } from "./roles";

export type { FormState } from "@/lib/form";

const MIN = 60 * 1000;
const TOO_MANY = "تعداد تلاش‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید.";

async function startSession(userId: string) {
  const meta = await getRequestMeta();
  const { token, expiresAt } = await createSession(userId, meta);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  return meta;
}

/** Session + audit + redirect (to change-password first when required). */
async function finishLogin(user: { id: string; role: Parameters<typeof dashboardPathFor>[0]; mustChangePassword: boolean }, ip: string | null, next: unknown, method?: string): Promise<never> {
  await startSession(user.id);
  await audit({ action: "auth.login", actorId: user.id, targetType: "User", targetId: user.id, ip, meta: method ? { secondFactor: method } : undefined });
  redirect(user.mustChangePassword ? CHANGE_PASSWORD_PATH : safeRedirectPath(next, dashboardPathFor(user.role)));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { name: String(formData.get("name") ?? ""), phone: String(formData.get("phone") ?? ""), password: String(formData.get("password") ?? "") };
  const values = { name: raw.name, phone: raw.phone };
  const { ip } = await getRequestMeta();
  if (!(await rateLimit(`register:ip:${ip ?? "unknown"}`, 5, 60 * MIN)).ok) return { error: TOO_MANY, values };

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };
  const { name, phone, password } = parsed.data;

  const exists = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (exists) return { fieldErrors: { phone: "این شماره قبلاً ثبت شده است. وارد شوید." }, values };

  let userId: string;
  try {
    // Role is never taken from the form: every self-registration is a customer.
    const user = await db.user.create({ data: { name, phone, passwordHash: await hashPassword(password), role: "CUSTOMER" } });
    userId = user.id;
  } catch (e) {
    logger.error("register failed", { error: e });
    return { error: "ثبت‌نام انجام نشد. دوباره تلاش کنید.", values };
  }
  await startSession(userId);
  await audit({ action: "auth.register", actorId: userId, targetType: "User", targetId: userId, ip });
  redirect(dashboardPathFor("CUSTOMER"));
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { phone: String(formData.get("phone") ?? ""), password: String(formData.get("password") ?? "") };
  const values = { phone: raw.phone };
  const next = formData.get("next");
  const { ip } = await getRequestMeta();

  if (!(await rateLimit(`login:ip:${ip ?? "unknown"}`, 20, 15 * MIN)).ok) return { error: TOO_MANY, values };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };
  const { phone, password } = parsed.data;
  const phoneKey = `login:phone:${phone}`;
  if (!(await rateLimit(phoneKey, 5, 15 * MIN)).ok) return { error: TOO_MANY, values };

  const user = await db.user.findUnique({ where: { phone } });
  const valid = user ? await verifyPassword(user.passwordHash, password) : (await fakeVerify(password), false);
  if (!user || !valid || user.status !== "ACTIVE" || user.deletedAt) {
    await audit({ action: "auth.login_failed", targetType: "User", targetId: user?.id, ip, meta: { reason: !user ? "unknown_user" : !valid ? "bad_password" : "inactive" } });
    return { error: "شماره موبایل یا رمز عبور اشتباه است.", values };
  }

  await resetRateLimit(phoneKey);
  if (user.totpEnabledAt) {
    // Password is right; the session starts only after the second step.
    const token = await createLoginChallenge(user.id, safeRedirectPath(next, "") || null);
    (await cookies()).set(CHALLENGE_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: CHALLENGE_TTL_MS / 1000,
    });
    redirect("/login/2fa");
  }
  return finishLogin(user, ip, next);
}

const CODE_EXPIRED = "مهلت ورود تمام شد. دوباره با رمز عبور وارد شوید.";

/** Second login step: TOTP code or a recovery code. */
export async function verifyTwoFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const code = String(formData.get("code") ?? "").slice(0, 40);
  const { ip } = await getRequestMeta();
  if (!(await rateLimit(`2fa:ip:${ip ?? "unknown"}`, 20, 15 * MIN)).ok) return { error: TOO_MANY };
  const store = await cookies();
  const challenge = await findLoginChallenge(store.get(CHALLENGE_COOKIE)?.value);
  if (!challenge) return { error: CODE_EXPIRED };
  if (!(await rateLimit(`2fa:user:${challenge.userId}`, 10, 15 * MIN)).ok) return { error: TOO_MANY };
  if (!code.trim()) return { fieldErrors: { code: "کد را وارد کنید." } };

  const user = await db.user.findUnique({ where: { id: challenge.userId } });
  if (!user || user.status !== "ACTIVE" || user.deletedAt) {
    await deleteLoginChallenge(challenge.id);
    return { error: CODE_EXPIRED };
  }
  const method = await verifySecondFactor(user.id, code);
  if (!method) {
    const left = await failLoginChallenge(challenge.id);
    await audit({ action: "auth.2fa_failed", targetType: "User", targetId: user.id, ip });
    return left > 0 ? { fieldErrors: { code: "کد درست نیست." } } : { error: CODE_EXPIRED };
  }
  await deleteLoginChallenge(challenge.id);
  store.delete(CHALLENGE_COOKIE);
  if (method === "recovery") await audit({ action: "auth.recovery_code_used", actorId: user.id, targetType: "User", targetId: user.id, ip });
  return finishLogin(user, ip, challenge.nextPath, method);
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(token);
  store.delete(SESSION_COOKIE);
  redirect("/");
}
