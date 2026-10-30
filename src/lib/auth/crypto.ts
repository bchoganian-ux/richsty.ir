import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM for small secrets at rest (TOTP secrets). Format: "v1.<iv>.<tag>.<ciphertext>" (base64url).
// GCM authenticates the data: any change to iv/tag/ciphertext makes decryption fail.

export class CryptoConfigError extends Error {}

function key(): Buffer {
  const raw = process.env.TOTP_ENCRYPTION_KEY;
  if (!raw) throw new CryptoConfigError("TOTP_ENCRYPTION_KEY is not set");
  const k = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (k.length !== 32) throw new CryptoConfigError("TOTP_ENCRYPTION_KEY must be 32 bytes (base64 or hex)");
  return k;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** Returns the plain text, or null if the value is malformed, tampered with or made with another key. */
export function decryptSecret(value: string): string | null {
  const [v, iv, tag, data] = value.split(".");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch (e) {
    if (e instanceof CryptoConfigError) throw e;
    return null;
  }
}
