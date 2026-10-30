import { createHash, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { toAsciiDigits } from "@/lib/validation";

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) — what Google Authenticator, Aegis, Microsoft Authenticator use.
const PERIOD = 30;
const ISSUER = "Rich Style";

export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = "admin") {
  return new TOTP({ issuer: ISSUER, label, algorithm: "SHA1", digits: 6, period: PERIOD, secret: Secret.fromBase32(secretBase32) });
}

export function totpUri(secretBase32: string, label: string): string {
  return totp(secretBase32, label).toString();
}

/** Normalizes user input: Persian digits, spaces and dashes allowed. */
export function normalizeCode(input: string): string {
  return toAsciiDigits(input).replace(/[\s-]/g, "");
}

/**
 * Checks a 6-digit code (±1 step for clock drift). Returns the accepted time step, or null.
 * A step at or before `lastStep` is rejected, so each code works only once (replay protection).
 */
export function verifyTotp(secretBase32: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  const token = normalizeCode(code);
  if (!/^\d{6}$/.test(token)) return null;
  const delta = totp(secretBase32).validate({ token, timestamp: now, window: 1 });
  if (delta === null) return null;
  const step = Math.floor(now / 1000 / PERIOD) + delta;
  if (lastStep !== null && step <= lastStep) return null;
  return step;
}

// ---- Recovery codes ----
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i
export const RECOVERY_CODE_COUNT = 10;

/** 10 random codes like "k7m2-x9qd-4hp3" (~74 bits each). */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(12);
    const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  });
}

export function normalizeRecoveryCode(input: string): string {
  return input.trim().toLowerCase().replace(/[\s-]/g, "");
}

/** High-entropy codes, so a plain SHA-256 is enough (no slow hash needed). */
export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}
