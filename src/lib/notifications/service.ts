import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { isSafeRelativePath } from "@/lib/cms/schema";
import { channels } from "./channels";

// In-app notifications. Created with the caller's transaction client, so the notification exists
// if and only if the event that caused it was committed. Text never contains private photos or
// other users' personal data (no phone numbers, no notes) — only short generic descriptions.

type Client = Prisma.TransactionClient | typeof db;

export type NotificationType =
  | "booking.requested"
  | "booking.status"
  | "booking.reschedule"
  | "order.status"
  | "payment.verified"
  | "refund.completed"
  | "settlement.created"
  | "settlement.paid"
  | "ticket.created"
  | "ticket.reply"
  | "ticket.status"
  | "schedule.conflict"
  | "application.new";

export type NotifyInput = { userId: string; type: NotificationType; title: string; body: string; link?: string | null };

/** Relative same-site path or null (never a full URL, "//host" or "javascript:"). */
export function safeLink(link: string | null | undefined): string | null {
  if (!link) return null;
  return link.length <= 300 && isSafeRelativePath(link) ? link : null;
}

export async function notify(client: Client, input: NotifyInput | NotifyInput[]) {
  const list = (Array.isArray(input) ? input : [input]).filter((n, i, all) => all.findIndex((m) => m.userId === n.userId) === i);
  if (list.length === 0) return;
  await client.notification.createMany({
    data: list.map((n) => ({ userId: n.userId, type: n.type, title: n.title.slice(0, 150), body: n.body.slice(0, 500), link: safeLink(n.link) })),
  });
  // Future SMS/email channels: all disabled for now (no provider chosen); they never send.
  for (const ch of channels) if (ch.enabled) for (const n of list) await ch.send(n);
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

export const NOTIFICATIONS_PAGE_SIZE = 20;
export async function listNotifications(userId: string, page: number) {
  const [total, rows] = await Promise.all([
    db.notification.count({ where: { userId } }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: (page - 1) * NOTIFICATIONS_PAGE_SIZE, take: NOTIFICATIONS_PAGE_SIZE }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / NOTIFICATIONS_PAGE_SIZE)) };
}

/** Marks one of the user's own notifications read; returns its link (null if not theirs). */
export async function markRead(userId: string, id: string) {
  const n = await db.notification.findFirst({ where: { id, userId } });
  if (!n) return null;
  if (!n.readAt) await db.notification.update({ where: { id }, data: { readAt: new Date() } });
  return { link: n.link };
}

export async function markAllRead(userId: string) {
  const r = await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  return r.count;
}

/** All active super admins (for the admin queue). */
export async function adminIds(client: Client = db) {
  return (await client.user.findMany({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, select: { id: true } })).map((u) => u.id);
}
