import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, fromTehran } from "@/lib/booking/time";
import { TICKET_PRIORITIES, TICKET_STATUSES } from "./access";

const listSelect = {
  id: true,
  subject: true,
  status: true,
  priority: true,
  lastActivityAt: true,
  createdAt: true,
  customer: { select: { name: true } },
  assignedTo: { select: { name: true } },
  category: { select: { name: true } },
  bookingId: true,
  orderId: true,
} satisfies Prisma.TicketSelect;

/** The customer's own tickets. */
export const listTicketsForCustomer = (customerId: string) => db.ticket.findMany({ where: { customerId }, orderBy: { lastActivityAt: "desc" }, take: 100, select: listSelect });

/** Tickets on bookings CURRENTLY assigned to this stylist (access moves with the booking). */
export const listTicketsForStylist = (stylistId: string) =>
  db.ticket.findMany({ where: { booking: { stylistId }, status: { not: "ARCHIVED" } }, orderBy: { lastActivityAt: "desc" }, take: 100, select: listSelect });

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
export const adminTicketQuerySchema = z.object({
  q: z.string().trim().max(80).catch(""),
  status: z.enum(TICKET_STATUSES).optional().catch(undefined),
  priority: z.enum(TICKET_PRIORITIES).optional().catch(undefined),
  category: z.string().max(40).optional().catch(undefined),
  assignee: z.string().max(40).optional().catch(undefined), // user id or "none"
  queue: z.enum(["admin", "stylist"]).optional().catch(undefined),
  from: date,
  to: date,
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type AdminTicketQuery = z.infer<typeof adminTicketQuerySchema>;
export const TICKETS_PAGE_SIZE = 30;

export async function listTicketsForAdmin(q: AdminTicketQuery) {
  const where: Prisma.TicketWhereInput = {};
  if (q.status) where.status = q.status;
  else where.status = { not: "ARCHIVED" };
  if (q.priority) where.priority = q.priority;
  if (q.category) where.categoryId = q.category;
  if (q.assignee) where.assignedToId = q.assignee === "none" ? null : q.assignee;
  if (q.queue === "admin") where.bookingId = null;
  if (q.queue === "stylist") where.bookingId = { not: null };
  if (q.q) where.OR = [{ subject: { contains: q.q } }, { customer: { name: { contains: q.q } } }];
  if (q.from || q.to) where.createdAt = { ...(q.from ? { gte: fromTehran(q.from, 0) } : {}), ...(q.to ? { lt: fromTehran(addDays(q.to, 1), 0) } : {}) };
  const [total, rows] = await Promise.all([
    db.ticket.count({ where }),
    db.ticket.findMany({ where, orderBy: [{ lastActivityAt: "desc" }], skip: (q.page - 1) * TICKETS_PAGE_SIZE, take: TICKETS_PAGE_SIZE, select: listSelect }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / TICKETS_PAGE_SIZE)) };
}

export const listTicketCategories = (activeOnly = false) => db.ticketCategory.findMany({ where: activeOnly ? { isActive: true } : {}, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
export const listAdmins = () => db.user.findMany({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } });

/** The customer's own bookings and orders, for the "related to" picker. */
export async function customerTicketTargets(customerId: string) {
  const [bookings, orders] = await Promise.all([
    db.booking.findMany({ where: { customerId }, orderBy: { startsAt: "desc" }, take: 30, select: { id: true, itemName: true, startsAt: true } }),
    db.order.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, createdAt: true, totalRials: true } }),
  ]);
  return { bookings, orders };
}
