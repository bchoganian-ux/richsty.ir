import "server-only";
import { db } from "@/lib/db";

// Read-only data for the «آرایشگر ارشد» (senior stylist) area. Pages call requireSeniorStylistPage() first.
// Deliberately less personal data than the admin views: customer NAME only (no phone, address or photos).

export async function seniorBookingDetail(id: string) {
  return db.booking.findUnique({
    where: { id },
    select: {
      id: true,
      itemName: true,
      startsAt: true,
      endsAt: true,
      durationMin: true,
      priceRials: true,
      status: true,
      paymentStatus: true,
      customerNote: true,
      requestedStartsAt: true,
      customer: { select: { name: true } },
      stylist: { select: { name: true } },
      history: { orderBy: { createdAt: "asc" }, select: { id: true, toStatus: true, reason: true, createdAt: true, actor: { select: { name: true } } } },
    },
  });
}

export async function seniorOrderDetail(id: string) {
  return db.order.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      fulfillment: true,
      totalRials: true,
      createdAt: true,
      customer: { select: { name: true } },
      items: { select: { id: true, name: true, quantity: true, unitPriceRials: true, lineTotalRials: true } },
      history: { orderBy: { createdAt: "asc" }, select: { id: true, toStatus: true, reason: true, createdAt: true, actor: { select: { name: true } } } },
    },
  });
}

/** Small counters for the senior overview page. */
export async function seniorOverview(now = new Date()) {
  const [upcoming, pendingReview, openOrders, stylists] = await Promise.all([
    db.booking.count({ where: { startsAt: { gte: now }, status: { in: ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED"] } } }),
    db.booking.count({ where: { status: "PENDING_STYLIST_REVIEW" } }),
    db.order.count({ where: { status: { in: ["PENDING_PAYMENT", "PAID", "PROCESSING", "SHIPPED", "READY_FOR_PICKUP", "REFUND_PENDING"] } } }),
    db.user.count({ where: { role: "STYLIST", status: "ACTIVE", deletedAt: null } }),
  ]);
  return { upcoming, pendingReview, openOrders, stylists };
}
