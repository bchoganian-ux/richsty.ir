import "server-only";
import { forbidden, redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { getCurrentUser } from "./current-user";
import { hasRole } from "./roles";

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden");
  }
}

export const CHANGE_PASSWORD_PATH = "/change-password";

/** For pages: sends guests to login, and users who must change their password to the change-password page. */
export async function requireUser(nextPath?: string, opts: { allowPendingPasswordChange?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  if (user.mustChangePassword && !opts.allowPendingPasswordChange) redirect(CHANGE_PASSWORD_PATH);
  return user;
}

/**
 * For pages: returns the user if they have one of the roles; otherwise renders app/forbidden.tsx with HTTP 403
 * (forbidden() throws). `forbidden` stays in the result so existing `if (forbidden)` checks keep compiling.
 */
export async function requireRolePage(allowed: readonly Role[], nextPath?: string) {
  const user = await requireUser(nextPath);
  if (!hasRole(user.role, allowed)) forbidden();
  return { user, forbidden: false as boolean };
}

/** «آرایشگر ارشد» = an active STYLIST with isSeniorStylist. For pages: anyone else gets HTTP 403. */
export function isSeniorStylist(user: { role: Role; isSeniorStylist: boolean }) {
  return user.role === "STYLIST" && user.isSeniorStylist;
}
export async function requireSeniorStylistPage(nextPath?: string) {
  const user = await requireUser(nextPath);
  if (!isSeniorStylist(user)) forbidden();
  return user;
}

/** For server actions and route handlers: throws if not allowed (also while a password change is pending). */
export async function assertRole(allowed: readonly Role[]) {
  const user = await getCurrentUser();
  if (!user || !hasRole(user.role, allowed) || user.mustChangePassword) throw new ForbiddenError();
  return user;
}

/** Any signed-in user (actions), optionally allowing a pending password change. */
export async function assertUser(opts: { allowPendingPasswordChange?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user || (user.mustChangePassword && !opts.allowPendingPasswordChange)) throw new ForbiddenError();
  return user;
}
