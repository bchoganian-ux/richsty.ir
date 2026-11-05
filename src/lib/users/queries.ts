import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { toAsciiDigits } from "@/lib/validation";
import { AUDIT_PAGE_SIZE, USERS_PAGE_SIZE, type AuditQuery, type UserListQuery } from "./schema";

const DAY = 24 * 60 * 60 * 1000;

export async function listUsers(q: UserListQuery) {
  const where: Prisma.UserWhereInput = {};
  if (q.role) where.role = q.role;
  if (q.status) where.status = q.status;
  if (q.deleted === "exclude") where.deletedAt = null;
  if (q.deleted === "only") where.deletedAt = { not: null };
  if (q.q) {
    const digits = toAsciiDigits(q.q).replace(/\D/g, "");
    where.OR = [{ name: { contains: q.q } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])];
  }
  const [total, rows] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: { id: true, name: true, phone: true, role: true, status: true, deletedAt: true, lastLoginAt: true, createdAt: true, totpEnabledAt: true },
    }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / USERS_PAGE_SIZE)) };
}

export async function getUserForAdmin(id: string) {
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      role: true,
      isSeniorStylist: true,
      status: true,
      deletedAt: true,
      lastLoginAt: true,
      createdAt: true,
      mustChangePassword: true,
      totpEnabledAt: true,
      teamMember: { select: { id: true, displayName: true, isPublished: true } },
      _count: { select: { sessions: true } },
    },
  });
  if (!user) return null;
  const history = await db.auditLog.findMany({
    where: { OR: [{ targetType: "User", targetId: id }, { actorId: id }] },
    orderBy: { createdAt: "desc" },
    take: 15,
    select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
  });
  return { user, history };
}

/**
 * Admin dashboard numbers. Definitions (also shown on the page):
 * - total: accounts not deleted; deleted: soft-deleted accounts
 * - byRole: not deleted, per role
 * - active: status ACTIVE and not deleted
 * - loggedIn30d: not deleted, last successful login within the last 30 days
 * - new7d / new30d: accounts created in the last 7 / 30 days (not deleted)
 */
export async function getUserMetrics(now = new Date()) {
  const alive = { deletedAt: null };
  const since = (days: number) => new Date(now.getTime() - days * DAY);
  const [total, deleted, byRole, active, loggedIn30d, new7d, new30d] = await Promise.all([
    db.user.count({ where: alive }),
    db.user.count({ where: { deletedAt: { not: null } } }),
    db.user.groupBy({ by: ["role"], where: alive, _count: { _all: true } }),
    db.user.count({ where: { ...alive, status: "ACTIVE" } }),
    db.user.count({ where: { ...alive, lastLoginAt: { gte: since(30) } } }),
    db.user.count({ where: { ...alive, createdAt: { gte: since(7) } } }),
    db.user.count({ where: { ...alive, createdAt: { gte: since(30) } } }),
  ]);
  const role = (r: string) => byRole.find((x) => x.role === r)?._count._all ?? 0;
  return { total, deleted, superAdmins: role("SUPER_ADMIN"), stylists: role("STYLIST"), customers: role("CUSTOMER"), active, loggedIn30d, new7d, new30d };
}

/** Tehran is UTC+03:30 (no DST since 2022): a "YYYY-MM-DD" filter means that Tehran day. */
function tehranDayStart(d: string) {
  return new Date(`${d}T00:00:00+03:30`);
}

export async function listAuditLogs(q: AuditQuery) {
  const where: Prisma.AuditLogWhereInput = {};
  if (q.action) where.action = { startsWith: q.action };
  if (q.actor) {
    const digits = toAsciiDigits(q.actor).replace(/\D/g, "");
    where.actor = digits.length >= 3 ? { phone: { contains: digits } } : { name: { contains: q.actor } };
  }
  if (q.from || q.to)
    where.createdAt = {
      ...(q.from ? { gte: tehranDayStart(q.from) } : {}),
      ...(q.to ? { lt: new Date(tehranDayStart(q.to).getTime() + DAY) } : {}),
    };
  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: { id: true, action: true, targetType: true, targetId: true, meta: true, ip: true, createdAt: true, actor: { select: { id: true, name: true, phone: true } } },
    }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}

export async function listAuditActions() {
  const rows = await db.auditLog.groupBy({ by: ["action"], orderBy: { action: "asc" } });
  return rows.map((r) => r.action);
}
