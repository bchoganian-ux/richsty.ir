import "server-only";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { decryptSecret, encryptSecret } from "./crypto";
import { verifyPassword } from "./password";
import { hashToken } from "./session";
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, totpUri, verifyTotp } from "./totp";

export class TwoFactorError extends Error {}

export const CHALLENGE_COOKIE = "rs_2fa";
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const CHALLENGE_MAX_ATTEMPTS = 5;

type Actor = { id: string; ip?: string | null };

/** Creates (or replaces) a pending, unconfirmed TOTP secret. */
export async function startEnrollment(actor: Actor) {
  const u = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { totpEnabledAt: true } });
  if (u.totpEnabledAt) throw new TwoFactorError("ورود دومرحله‌ای قبلاً فعال شده است.");
  await db.user.update({ where: { id: actor.id }, data: { totpSecretEnc: encryptSecret(generateTotpSecret()), totpLastStep: null } });
}

/** Pending enrollment for the setup screen: QR code (data URL) + manual key. */
export async function getPendingEnrollment(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true, totpSecretEnc: true, totpEnabledAt: true } });
  if (u.totpEnabledAt || !u.totpSecretEnc) return null;
  const secret = decryptSecret(u.totpSecretEnc);
  if (!secret) return null;
  const uri = totpUri(secret, u.phone);
  return { secret, qrDataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
}

/** Confirms the pending secret with a code; enables 2FA and returns 10 recovery codes (shown once). */
export async function confirmEnrollment(code: string, actor: Actor): Promise<string[]> {
  const u = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { totpSecretEnc: true, totpEnabledAt: true } });
  if (u.totpEnabledAt) throw new TwoFactorError("ورود دومرحله‌ای قبلاً فعال شده است.");
  const secret = u.totpSecretEnc ? decryptSecret(u.totpSecretEnc) : null;
  if (!secret) throw new TwoFactorError("ابتدا راه‌اندازی را شروع کنید.");
  const step = verifyTotp(secret, code, null);
  if (step === null) throw new TwoFactorError("کد وارد‌شده درست نیست. ساعت گوشی را بررسی کنید و دوباره امتحان کنید.");
  const codes = generateRecoveryCodes();
  await db.$transaction([
    db.user.update({ where: { id: actor.id }, data: { totpEnabledAt: new Date(), totpLastStep: step } }),
    db.recoveryCode.deleteMany({ where: { userId: actor.id } }),
    db.recoveryCode.createMany({ data: codes.map((c) => ({ userId: actor.id, codeHash: hashRecoveryCode(c) })) }),
  ]);
  await audit({ action: "auth.2fa_enabled", actorId: actor.id, targetType: "User", targetId: actor.id, ip: actor.ip });
  return codes;
}

/**
 * Checks a TOTP code (each time step accepted once) or an unused recovery code (marked used).
 * Both updates are conditional, so two parallel requests cannot use the same code.
 */
export async function verifySecondFactor(userId: string, code: string): Promise<"totp" | "recovery" | null> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { totpSecretEnc: true, totpEnabledAt: true, totpLastStep: true } });
  if (!u?.totpEnabledAt || !u.totpSecretEnc) return null;
  const secret = decryptSecret(u.totpSecretEnc);
  if (secret) {
    const step = verifyTotp(secret, code, u.totpLastStep);
    if (step !== null) {
      const r = await db.user.updateMany({ where: { id: userId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] }, data: { totpLastStep: step } });
      return r.count === 1 ? "totp" : null;
    }
  }
  const used = await db.recoveryCode.updateMany({ where: { userId, codeHash: hashRecoveryCode(code), usedAt: null }, data: { usedAt: new Date() } });
  return used.count > 0 ? "recovery" : null;
}

export async function remainingRecoveryCodes(userId: string) {
  return db.recoveryCode.count({ where: { userId, usedAt: null } });
}

/** Turns 2FA off; requires the current password and a valid code. */
export async function disableTwoFactor(password: string, code: string, actor: Actor) {
  const u = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { passwordHash: true, totpEnabledAt: true } });
  if (!u.totpEnabledAt) throw new TwoFactorError("ورود دومرحله‌ای فعال نیست.");
  if (!(await verifyPassword(u.passwordHash, password))) throw new TwoFactorError("رمز عبور فعلی درست نیست.");
  if (!(await verifySecondFactor(actor.id, code))) throw new TwoFactorError("کد تأیید درست نیست.");
  await db.$transaction([
    db.user.update({ where: { id: actor.id }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } }),
    db.recoveryCode.deleteMany({ where: { userId: actor.id } }),
  ]);
  await audit({ action: "auth.2fa_disabled", actorId: actor.id, targetType: "User", targetId: actor.id, ip: actor.ip });
}

// ---- Pending login challenge (between password and code) ----

export async function createLoginChallenge(userId: string, nextPath: string | null) {
  const token = randomBytes(32).toString("base64url");
  await db.loginChallenge.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } });
  await db.loginChallenge.create({ data: { id: hashToken(token), userId, nextPath: nextPath?.slice(0, 200) ?? null, expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) } });
  return token;
}

/** Valid, unexpired challenge for a cookie token, or null. */
export async function findLoginChallenge(token: string | undefined) {
  if (!token || token.length > 100) return null;
  const c = await db.loginChallenge.findUnique({ where: { id: hashToken(token) } });
  if (!c) return null;
  if (c.expiresAt.getTime() <= Date.now() || c.attempts >= CHALLENGE_MAX_ATTEMPTS) {
    await db.loginChallenge.deleteMany({ where: { id: c.id } });
    return null;
  }
  return c;
}

/** Counts a failed attempt; the challenge is dropped after the limit (user must log in again). */
export async function failLoginChallenge(id: string) {
  const c = await db.loginChallenge.update({ where: { id }, data: { attempts: { increment: 1 } } });
  if (c.attempts >= CHALLENGE_MAX_ATTEMPTS) await db.loginChallenge.deleteMany({ where: { id } });
  return CHALLENGE_MAX_ATTEMPTS - c.attempts;
}

export async function deleteLoginChallenge(id: string) {
  await db.loginChallenge.deleteMany({ where: { id } });
}
