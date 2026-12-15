import type { Role } from "@/generated/prisma/enums";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "مدیر کل",
  SALON_OWNER: "مدیر سالن",
  STYLIST: "آرایشگر",
  CUSTOMER: "مشتری",
};

/** The dashboard each role lands on after login. */
export function dashboardPathFor(role: Role): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin";
    case "SALON_OWNER":
      return "/salon";
    case "STYLIST":
      return "/stylist";
    default:
      return "/account";
  }
}

export function hasRole(role: Role | undefined | null, allowed: readonly Role[]): boolean {
  return !!role && allowed.includes(role);
}
