import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { getCurrentUser } from "./current-user";
import { hasRole } from "./roles";

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden");
  }
}

/** For pages: sends guests to login. */
export async function requireUser(nextPath?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  return user;
}

/** For pages: returns the user if they have one of the roles, otherwise `{ forbidden: true }`. */
export async function requireRolePage(allowed: readonly Role[], nextPath?: string) {
  const user = await requireUser(nextPath);
  return hasRole(user.role, allowed) ? { user, forbidden: false as const } : { user, forbidden: true as const };
}

/** For server actions and route handlers: throws if not allowed. */
export async function assertRole(allowed: readonly Role[]) {
  const user = await getCurrentUser();
  if (!user || !hasRole(user.role, allowed)) throw new ForbiddenError();
  return user;
}
