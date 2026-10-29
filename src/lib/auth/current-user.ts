import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, validateSessionToken, type SessionUser } from "./session";

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** Current user for this request (validated against the DB, cached per request). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const result = await validateSessionToken(token);
  if (!result) return null;
  if (result.renewed) {
    // Cookies can only be set in actions/route handlers; ignore during page render.
    try {
      store.set(SESSION_COOKIE, token!, sessionCookieOptions(result.expiresAt));
    } catch {}
  }
  return result.user;
});

export async function getRequestMeta() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}
