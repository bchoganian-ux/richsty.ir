import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { Role, UserStatus } from "@/generated/prisma/client";

export const SESSION_COOKIE = "rs_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RENEW_BEFORE_MS = 15 * 24 * 60 * 60 * 1000; // slide expiry when < 15 days left

export type SessionUser = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
  isSeniorStylist: boolean;
  twoFactorEnabled: boolean;
  salonId: string | null;
  ownedSalonId: string | null;
};

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null } = {}) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      id: hashToken(token),
      userId,
      expiresAt,
      ip: meta.ip?.slice(0, 45) ?? null,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
    },
  });
  return { token, expiresAt };
}

/** Returns the user for a valid token, or null. Expired sessions and inactive/deleted users are rejected. */
export async function validateSessionToken(
  token: string | undefined | null,
): Promise<{ user: SessionUser; expiresAt: Date; renewed: boolean } | null> {
  if (!token || token.length > 100) return null;
  const id = hashToken(token);
  const session = await db.session.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          status: true,
          deletedAt: true,
          mustChangePassword: true,
          isSeniorStylist: true,
          totpEnabledAt: true,
          salonId: true,
          ownedSalon: { select: { id: true } },
        },
      },
    },
  });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now) {
    await db.session.deleteMany({ where: { id } });
    return null;
  }
  const { deletedAt, totpEnabledAt, ownedSalon, ...rest } = session.user;
  // The senior flag only counts for stylists (a changed role never keeps it).
  const user: SessionUser = {
    ...rest,
    isSeniorStylist: rest.role === "STYLIST" && rest.isSeniorStylist,
    twoFactorEnabled: !!totpEnabledAt,
    ownedSalonId: ownedSalon?.id ?? null,
  };
  if (deletedAt || user.status !== "ACTIVE") {
    await db.session.deleteMany({ where: { userId: user.id } });
    return null;
  }
  let expiresAt = session.expiresAt;
  let renewed = false;
  if (expiresAt.getTime() - now < RENEW_BEFORE_MS) {
    expiresAt = new Date(now + SESSION_TTL_MS);
    await db.session.update({ where: { id }, data: { expiresAt } });
    renewed = true;
  }
  return { user, expiresAt, renewed };
}

export async function invalidateSession(token: string) {
  await db.session.deleteMany({ where: { id: hashToken(token) } });
}

export async function invalidateAllUserSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

/** Logs the user out everywhere except the session with `keepToken`. */
export async function invalidateOtherSessions(userId: string, keepToken: string | undefined) {
  await db.session.deleteMany({ where: { userId, ...(keepToken ? { NOT: { id: hashToken(keepToken) } } : {}) } });
}
