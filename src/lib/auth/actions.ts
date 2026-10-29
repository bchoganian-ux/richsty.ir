"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { audit } from "@/lib/audit";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { loginSchema, registerSchema, safeRedirectPath } from "@/lib/validation";
import { fakeVerify, hashPassword, verifyPassword } from "./password";
import { SESSION_COOKIE, createSession, invalidateSession } from "./session";
import { getRequestMeta, sessionCookieOptions } from "./current-user";
import { dashboardPathFor } from "./roles";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | undefined;

const MIN = 60 * 1000;
const TOO_MANY = "تعداد تلاش‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید.";

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

async function startSession(userId: string) {
  const meta = await getRequestMeta();
  const { token, expiresAt } = await createSession(userId, meta);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return meta;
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
  await startSession(user.id);
  await audit({ action: "auth.login", actorId: user.id, targetType: "User", targetId: user.id, ip });
  redirect(safeRedirectPath(next, dashboardPathFor(user.role)));
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(token);
  store.delete(SESSION_COOKIE);
  redirect("/");
}
