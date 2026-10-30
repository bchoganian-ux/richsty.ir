import { db } from "@/lib/db";
import { redact } from "@/lib/logger";
import type { Prisma } from "@/generated/prisma/client";

export type AuditAction =
  | "auth.register"
  | "auth.login"
  | "auth.login_failed"
  | "auth.logout"
  | "user.role_changed"
  | "user.status_changed"
  | "cms.settings_updated"
  | "cms.menu_created"
  | "cms.menu_updated"
  | "cms.menu_deleted"
  | "cms.menu_reordered"
  | "cms.page_created"
  | "cms.page_updated"
  | "cms.page_deleted"
  | "cms.home_section_created"
  | "cms.home_section_updated"
  | "cms.home_section_deleted"
  | "cms.home_section_reordered"
  | "cms.team_created"
  | "cms.team_updated"
  | "cms.team_deleted"
  | "cms.team_reordered"
  | "cms.badge_created"
  | "cms.badge_updated"
  | "cms.badge_deleted"
  | "cms.badge_reordered"
  | "upload.created"
  | "upload.deleted"
  | "contact.message_received"
  | "contact.message_handled";

export async function audit(entry: {
  action: AuditAction;
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  ip?: string | null;
}) {
  await db.auditLog.create({
    data: {
      action: entry.action,
      actorId: entry.actorId ?? null,
      targetType: entry.targetType,
      targetId: entry.targetId,
      meta: entry.meta ? (redact(entry.meta) as Prisma.InputJsonValue) : undefined,
      ip: entry.ip?.slice(0, 45) ?? null,
    },
  });
}
