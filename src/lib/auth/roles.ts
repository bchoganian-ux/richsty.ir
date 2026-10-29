import type { Role } from "@/generated/prisma/enums";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "مدیر کل",
  STYLIST: "آرایشگر",
  CUSTOMER: "مشتری",
};

/** The dashboard each role lands on after login. */
export function dashboardPathFor(role: Role): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin";
    case "STYLIST":
      return "/stylist";
    default:
      return "/account";
  }
}

export function hasRole(role: Role | undefined | null, allowed: readonly Role[]): boolean {
  return !!role && allowed.includes(role);
}
