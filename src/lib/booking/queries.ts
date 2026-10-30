import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { BOOKING_STATUSES, FINAL_STATUSES } from "./state-machine";
import { fromTehran, addDays } from "./time";

export const BOOKINGS_PAGE_SIZE = 20;

const listSelect = {
  id: true,
  itemName: true,
  startsAt: true,
  endsAt: true,
  status: true,
  paymentStatus: true,
  priceRials: true,
  customer: { select: { name: true } },
  stylist: { select: { name: true } },
} satisfies Prisma.BookingSelect;

/** Upcoming/open first, then past (customer's own only). */
export async function listBookingsForCustomer(customerId: string) {
  return db.booking.findMany({ where: { customerId }, orderBy: { startsAt: "desc" }, take: 100, select: listSelect });
}

/** Bookings assigned to this stylist only. `scope`: open (not final) or all recent. */
export async function listBookingsForStylist(stylistId: string, scope: "open" | "all") {
  return db.booking.findMany({
    where: { stylistId, ...(scope === "open" ? { status: { notIn: FINAL_STATUSES } } : {}) },
    orderBy: { startsAt: scope === "open" ? "asc" : "desc" },
    take: 100,
    select: listSelect,
  });
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
export const adminBookingQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional().catch(undefined),
  stylist: z.string().max(40).optional().catch(undefined),
  from: date,
  to: date,
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type AdminBookingQuery = z.infer<typeof adminBookingQuerySchema>;

export async function listBookingsForAdmin(q: AdminBookingQuery) {
  const where: Prisma.BookingWhereInput = {};
  if (q.status) where.status = q.status;
  if (q.stylist) where.stylistId = q.stylist;
  if (q.from || q.to) where.startsAt = { ...(q.from ? { gte: fromTehran(q.from, 0) } : {}), ...(q.to ? { lt: fromTehran(addDays(q.to, 1), 0) } : {}) };
  const [total, rows] = await Promise.all([
    db.booking.count({ where }),
    db.booking.findMany({ where, orderBy: { startsAt: "desc" }, skip: (q.page - 1) * BOOKINGS_PAGE_SIZE, take: BOOKINGS_PAGE_SIZE, select: listSelect }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / BOOKINGS_PAGE_SIZE)) };
}

export const listStylistsForAdmin = () => db.user.findMany({ where: { role: "STYLIST", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } });
