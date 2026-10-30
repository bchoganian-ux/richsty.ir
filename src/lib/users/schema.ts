import { randomBytes } from "node:crypto";
import { z } from "zod";
import { normalizeIranMobile } from "@/lib/validation";

export const ROLES = ["SUPER_ADMIN", "STYLIST", "CUSTOMER"] as const;
export type RoleName = (typeof ROLES)[number];
export const STATUSES = ["ACTIVE", "INACTIVE"] as const;
export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = { ACTIVE: "فعال", INACTIVE: "غیرفعال" };
export const USERS_PAGE_SIZE = 20;
export const AUDIT_PAGE_SIZE = 50;

const name = z.string().trim().min(2, "نام را کامل وارد کنید.").max(100, "نام بیش از حد طولانی است.");
const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeIranMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "شماره موبایل معتبر نیست." });
      return z.NEVER;
    }
    return n;
  });
const email = z
  .string()
  .trim()
  .max(191)
  .transform((v) => (v === "" ? null : v.toLowerCase()))
  .refine((v) => v === null || z.email().safeParse(v).success, "ایمیل معتبر نیست.");

export const userEditSchema = z.object({ name, phone, email });
export type UserEditInput = z.infer<typeof userEditSchema>;
export const userCreateSchema = userEditSchema.extend({ role: z.enum(ROLES, "نقش نامعتبر است.") });
export type UserCreateInput = z.infer<typeof userCreateSchema>;
/** Self-service profile: phone cannot be changed until SMS verification exists. */
export const profileSchema = z.object({ name, email });
export type ProfileInput = z.infer<typeof profileSchema>;
export const roleSchema = z.enum(ROLES, "نقش نامعتبر است.");
export const statusSchema = z.enum(STATUSES, "وضعیت نامعتبر است.");

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
export const userFromForm = (fd: FormData) => ({ name: str(fd, "name"), phone: str(fd, "phone"), email: str(fd, "email"), role: str(fd, "role") });
export const profileFromForm = (fd: FormData) => ({ name: str(fd, "name"), email: str(fd, "email") });

// ---- List / audit filters (from search params; invalid values fall back to defaults) ----
const page = z.coerce.number().int().min(1).max(10000).catch(1);
export const userListQuerySchema = z.object({
  q: z.string().trim().max(50).catch(""),
  role: z.enum(ROLES).optional().catch(undefined),
  status: z.enum(STATUSES).optional().catch(undefined),
  deleted: z.enum(["exclude", "include", "only"]).catch("exclude"),
  page,
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
export const auditQuerySchema = z.object({
  action: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z0-9_.]*$/)
    .catch(""),
  actor: z.string().trim().max(50).catch(""),
  from: date,
  to: date,
  page,
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

/** Temporary password for admin-created accounts and resets: 14 chars, no look-alike characters. */
export function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(14), (b) => alphabet[b % alphabet.length]).join("");
}
