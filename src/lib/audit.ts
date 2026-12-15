import { db } from "@/lib/db";
import { redact } from "@/lib/logger";
import type { Prisma } from "@/generated/prisma/client";

export type AuditAction =
  | "auth.register"
  | "auth.login"
  | "auth.login_failed"
  | "auth.logout"
  | "auth.password_changed"
  | "auth.2fa_enabled"
  | "auth.2fa_disabled"
  | "auth.2fa_failed"
  | "auth.recovery_code_used"
  | "user.created"
  | "user.updated"
  | "user.deleted"
  | "user.password_reset"
  | "user.profile_updated"
  | "user.role_changed"
  | "user.status_changed"
  | "user.senior_changed"
  | "application.created"
  | "application.status_changed"
  | "application.approved"
  | "application.profile_published"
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
  | "contact.message_handled"
  | "catalog.created"
  | "catalog.updated"
  | "catalog.deleted"
  | "catalog.reordered"
  | "catalog.image_added"
  | "catalog.image_removed"
  | "catalog.stylists_changed"
  | "booking.settings_updated"
  | "booking.created"
  | "booking.status_changed"
  | "booking.payment_recorded"
  | "booking.photo_added"
  | "booking.schedule_updated"
  | "order.created"
  | "order.status_changed"
  | "payment.started"
  | "payment.verified"
  | "payment.failed"
  | "payment.cancelled"
  | "finance.adjustment"
  | "finance.refund_started"
  | "finance.refund_completed"
  | "finance.settlement_created"
  | "finance.settlement_paid"
  | "finance.settings_updated"
  | "ticket.created"
  | "ticket.replied"
  | "ticket.internal_note"
  | "ticket.status_changed"
  | "ticket.assigned"
  | "ticket.category_saved"
  | "consent.granted"
  | "consent.withdrawn"
  | "consent.text_updated"
  | "portfolio.created"
  | "portfolio.published"
  | "portfolio.unpublished"
  | "portfolio.withdrawn"
  | "portfolio.updated"
  | "portfolio.deleted"
  | "salon.registered"
  | "salon.updated"
  | "salon.stylist_created"
  | "salon.stylist_commission_updated"
  | "salon.service_created"
  | "salon.service_toggled"
  | "salon.subscription_activated"
  | "admin.salon_updated"
  | "admin.monetization_updated"
  | "admin.plan_created"
  | "admin.plan_updated"
  | "admin.plan_toggled"
  | "portfolio.settings_updated"
  | "blog.saved"
  | "blog.published"
  | "blog.unpublished"
  | "blog.deleted"
  | "blog.taxonomy_saved";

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
