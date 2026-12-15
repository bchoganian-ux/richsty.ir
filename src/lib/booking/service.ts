import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { saveImageUpload } from "@/lib/uploads/service";
import { postManualPayment } from "@/lib/payments/service";
import { settleBookingSafely } from "@/lib/finance/settlements";
import { createDraftSafely } from "@/lib/portfolio/service";
import { Prisma } from "@/generated/prisma/client";
import { computeSlots, validateRanges, type MinuteRange, type TimeRange } from "./availability";
import { notify } from "@/lib/notifications/service";
import { BLOCKING_STATUSES, checkTransition, initialStatus, STATUS_LABELS, type BookingStatusName, type Party } from "./state-machine";
import { addDays, formatTehranDay, formatTehranTime, fromTehran, isDateString, tehranDate, weekdayOf } from "./time";
import { packageDuration } from "@/lib/catalog/duration";
import { occurrenceOn, ruleOverlaps, validateRule, type Interval, type RecurringRule } from "./recurrence";

export class BookingError extends Error {}
/** Thrown when new unavailability overlaps active bookings and the user has not confirmed yet. */
export class ScheduleConflictError extends BookingError {
  constructor(public conflicts: string[]) {
    super("این بازه با نوبت‌های فعال تداخل دارد. نوبت‌ها لغو نمی‌شوند؛ برای ثبت، تداخل را تأیید کنید تا مدیر سالن مطلع شود.");
  }
}

type Tx = Prisma.TransactionClient;
type Client = Tx | typeof db;
export type Viewer = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER" };
type Actor = Viewer & { ip?: string | null };
// READ COMMITTED: after waiting for a lock, the overlap check must see bookings committed meanwhile
// (MariaDB's default REPEATABLE READ would keep the snapshot from the first read and miss them).
// Parallel bookings wait for the stylist lock; give them time instead of failing on pool/timeout limits.
const TX_OPTS = { maxWait: 15_000, timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

// ---- Settings ----

export const BOOKING_DEFAULTS = {
  stylistApprovalRequired: true,
  customerConfirmRequired: true,
  autoCompleteAfterHours: null as number | null,
  slotStepMin: 15,
  horizonDays: 30,
  minLeadMinutes: 120,
  customerChangeCutoffHours: 24,
  priceDisplayUnit: "RIAL" as "RIAL" | "TOMAN",
};
export type BookingSettings = typeof BOOKING_DEFAULTS;

export async function getBookingSettings(client: Client = db): Promise<BookingSettings> {
  const s = await client.bookingSetting.findUnique({ where: { id: "booking" } });
  if (!s) return BOOKING_DEFAULTS;
  const { id: _id, updatedAt: _u, ...rest } = s;
  return rest;
}

export async function saveBookingSettings(input: BookingSettings, actor: Actor) {
  await db.bookingSetting.upsert({ where: { id: "booking" }, create: { id: "booking", ...input }, update: input });
  await audit({ action: "booking.settings_updated", actorId: actor.id, targetType: "BookingSetting", targetId: "booking", ip: actor.ip, meta: input });
}

// ---- Bookable items ----

export type ItemRef = { serviceId?: string | null; packageId?: string | null };
export type BookableItem = { kind: "service" | "package"; id: string; slug: string; name: string; durationMin: number; priceRials: bigint; serviceIds: string[] };

/** Active, bookable service or package (with its duration and price). */
export async function resolveItem(ref: ItemRef, client: Client = db): Promise<BookableItem | null> {
  if (ref.serviceId) {
    const s = await client.service.findFirst({ where: { id: ref.serviceId, isActive: true, isBookable: true, OR: [{ categoryId: null }, { category: { isActive: true } }] } });
    if (!s || s.priceRials == null || s.durationMin == null) return null; // price/duration not set yet: not bookable
    return { kind: "service", id: s.id, slug: s.slug, name: s.name, durationMin: s.durationMin, priceRials: s.priceRials, serviceIds: [s.id] };
  }
  if (ref.packageId) {
    const p = await client.package.findFirst({ where: { id: ref.packageId, isActive: true, isBookable: true }, include: { services: { include: { service: true } } } });
    if (!p || p.services.length === 0 || p.services.some((x) => !x.service.isActive)) return null;
    const duration = packageDuration(p);
    if (duration == null) return null;
    return { kind: "package", id: p.id, slug: p.slug, name: p.name, durationMin: duration, priceRials: p.priceRials, serviceIds: p.services.map((x) => x.serviceId) };
  }
  return null;
}

/** Active stylists who offer every service of the item. Optionally filtered by salonId. */
export async function stylistsForItem(item: BookableItem, client: Client = db, salonId?: string) {
  return client.user.findMany({
    where: {
      role: "STYLIST",
      status: "ACTIVE",
      deletedAt: null,
      ...(salonId ? { salonId } : {}),
      AND: item.serviceIds.map((serviceId) => ({ stylistServices: { some: { serviceId } } })),
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      lineTitle: true,
      salonId: true,
      salon: { select: { id: true, name: true, slug: true, gender: true, neighborhood: true } },
      teamMember: { select: { displayName: true, isPublished: true } },
    },
  });
}

async function assertStylistOffers(client: Client, stylistId: string, item: BookableItem) {
  const ok = (await stylistsForItem(item, client)).some((s) => s.id === stylistId);
  if (!ok) throw new BookingError("این آرایشگر این خدمت را ارائه نمی‌دهد.");
}

// ---- Availability ----

async function stylistDay(client: Client, stylistId: string, date: string, excludeBookingId?: string) {
  const weekday = weekdayOf(date);
  const dayStart = fromTehran(date, 0);
  const dayEnd = fromTehran(addDays(date, 1), 0);
  const [working, breaks, timeOff, rules, bookings] = await Promise.all([
    client.stylistWorkingHours.findMany({ where: { stylistId, weekday }, select: { startMin: true, endMin: true } }),
    client.stylistBreak.findMany({ where: { stylistId, weekday }, select: { startMin: true, endMin: true } }),
    client.stylistTimeOff.findMany({ where: { stylistId, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } }, select: { startsAt: true, endsAt: true } }),
    client.stylistRecurringBlock.findMany({ where: { stylistId, AND: [{ OR: [{ startDate: null }, { startDate: { lte: date } }] }, { OR: [{ endDate: null }, { endDate: { gte: date } }] }] } }),
    client.booking.findMany({
      where: { stylistId, status: { in: BLOCKING_STATUSES }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart }, ...(excludeBookingId ? { NOT: { id: excludeBookingId } } : {}) },
      select: { startsAt: true, endsAt: true },
    }),
  ]);
  const recurring = rules.map((r) => occurrenceOn(r, date)).filter((o): o is Interval => o !== null);
  const blocked: TimeRange[] = [...timeOff.map((t) => ({ start: t.startsAt, end: t.endsAt })), ...recurring, ...bookings.map((b) => ({ start: b.startsAt, end: b.endsAt }))];
  return { working, breaks, blocked };
}

export async function getSlots(stylistId: string, item: BookableItem, date: string, opts: { now?: Date; excludeBookingId?: string; client?: Client } = {}) {
  if (!isDateString(date)) return [];
  const client = opts.client ?? db;
  const settings = await getBookingSettings(client);
  const day = await stylistDay(client, stylistId, date, opts.excludeBookingId);
  return computeSlots({ date, durationMin: item.durationMin, ...day, stepMin: settings.slotStepMin, now: opts.now ?? new Date(), minLeadMinutes: settings.minLeadMinutes, horizonDays: settings.horizonDays });
}

/** Locks the stylist row: every booking write for one stylist runs one at a time. */
async function lockStylist(tx: Tx, stylistId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE id = ${stylistId} FOR UPDATE`;
  if (!rows[0]) throw new BookingError("آرایشگر پیدا نشد.");
}

async function assertSlotFree(tx: Tx, stylistId: string, item: BookableItem, startsAt: Date, now: Date, excludeBookingId?: string) {
  const slots = await getSlots(stylistId, item, tehranDate(startsAt), { now, excludeBookingId, client: tx });
  if (!slots.some((s) => s.getTime() === startsAt.getTime())) throw new BookingError("این زمان دیگر آزاد نیست. لطفاً زمان دیگری انتخاب کنید.");
}

// ---- Create ----

export type CreateBookingInput = ItemRef & { stylistId: string; startsAt: Date; customerNote: string | null };

/**
 * Creates a booking. Inside one transaction: lock the stylist row (FOR UPDATE), re-check the slot
 * against hours, breaks, time off and other bookings, then insert. Parallel requests for the same
 * slot queue on the lock, so only the first can succeed.
 */
export async function createBooking(input: CreateBookingInput, customer: Actor, now = new Date()) {
  if (customer.role !== "CUSTOMER") throw new BookingError("فقط مشتری‌ها می‌توانند نوبت رزرو کنند.");
  const booking = await db.$transaction(async (tx) => {
    await lockStylist(tx, input.stylistId); // first statement: everything below runs under the lock
    const item = await resolveItem(input, tx);
    if (!item) throw new BookingError("این خدمت برای رزرو در دسترس نیست.");
    await assertStylistOffers(tx, input.stylistId, item);
    await assertSlotFree(tx, input.stylistId, item, input.startsAt, now);
    const settings = await getBookingSettings(tx);
    const status = initialStatus(settings.stylistApprovalRequired);
    const stylistRow = await tx.user.findUnique({ where: { id: input.stylistId }, select: { salonId: true } });
    return tx.booking.create({
      data: {
        customerId: customer.id,
        stylistId: input.stylistId,
        salonId: stylistRow?.salonId ?? null,
        serviceId: item.kind === "service" ? item.id : null,
        packageId: item.kind === "package" ? item.id : null,
        itemName: item.name,
        startsAt: input.startsAt,
        endsAt: new Date(input.startsAt.getTime() + item.durationMin * 60_000),
        durationMin: item.durationMin,
        priceRials: item.priceRials,
        status,
        customerNote: input.customerNote,
        history: { create: { fromStatus: null, toStatus: status, actorId: customer.id } },
      },
    }).then(async (created) => {
      await notify(tx, {
        userId: created.stylistId,
        type: "booking.requested",
        title: status === "PENDING_STYLIST_REVIEW" ? "درخواست نوبت جدید" : "نوبت جدید",
        body: `${created.itemName} – ${formatTehranDay(tehranDate(created.startsAt))}، ساعت ${formatTehranTime(created.startsAt)}`,
        link: `/stylist/bookings/${created.id}`,
      });
      return created;
    });
  }, TX_OPTS);
  await audit({ action: "booking.created", actorId: customer.id, targetType: "Booking", targetId: booking.id, ip: customer.ip, meta: { stylistId: booking.stylistId, startsAt: booking.startsAt.toISOString(), priceRials: booking.priceRials.toString() } });
  return booking;
}

// ---- Access ----

/** The viewer's role in this booking, or null if they may not see it (customer owner, assigned stylist, admin). */
export function partyFor(b: { customerId: string; stylistId: string }, v: Viewer): Party | null {
  if (v.role === "SUPER_ADMIN") return "ADMIN";
  if (v.role === "STYLIST" && b.stylistId === v.id) return "STYLIST";
  if (v.role === "CUSTOMER" && b.customerId === v.id) return "CUSTOMER";
  return null;
}

/** Booking with history and photos, only if the viewer may see it (null otherwise: no existence leak). */
export async function getBookingForViewer(id: string, v: Viewer) {
  const b = await db.booking.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
      stylist: { select: { id: true, name: true } },
      service: { select: { slug: true } },
      package: { select: { slug: true } },
      history: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } },
      photos: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, createdAt: true, upload: { select: { alt: true } } } },
    },
  });
  if (!b) return null;
  const party = partyFor(b, v);
  return party ? { booking: b, party } : null;
}

// ---- Status changes ----

type LockedBooking = { id: string; customerId: string; stylistId: string; status: BookingStatusName; startsAt: Date };

async function lockBooking(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<LockedBooking[]>`SELECT id, customerId, stylistId, status, startsAt FROM Booking WHERE id = ${id} FOR UPDATE`;
  return rows[0] ?? null;
}

const NOT_FOUND = "رزرو پیدا نشد.";

/**
 * Applies one status change after checking the transition table. Runs on the locked booking row,
 * so two parallel requests cannot both apply; repeating a change already made is a no-op.
 */
export async function changeStatus(
  id: string,
  to: BookingStatusName,
  actor: Actor,
  opts: { reason?: string | null; approveReschedule?: boolean; now?: Date } = {},
) {
  const now = opts.now ?? new Date();
  if (to === "RESCHEDULE_REQUESTED") throw new BookingError("برای تغییر زمان، زمان جدید را انتخاب کنید."); // see requestReschedule
  const result = await db.$transaction(async (tx) => {
    const b = await lockBooking(tx, id);
    const party = b && partyFor(b, actor);
    if (!b || !party) throw new BookingError(NOT_FOUND);
    const settings = await getBookingSettings(tx);
    const afterPhotos = await tx.bookingPhoto.count({ where: { bookingId: id, kind: "AFTER" } });
    const check = checkTransition(b.status, to, party, {
      now,
      startsAt: b.startsAt,
      customerChangeCutoffHours: settings.customerChangeCutoffHours,
      customerConfirmRequired: settings.customerConfirmRequired,
      afterPhotos,
      reason: opts.reason,
    });
    if (!check.ok) throw new BookingError(check.error);
    if (check.noop) return { changed: false, from: b.status };

    const data: Prisma.BookingUpdateInput = { status: to };
    if (to === "IN_PROGRESS") Object.assign(data, { arrivedAt: now, arrivedById: actor.id });
    if (b.status === "RESCHEDULE_REQUESTED") {
      const full = await tx.booking.findUniqueOrThrow({ where: { id } });
      if (to === "AWAITING_APPOINTMENT" && opts.approveReschedule && full.requestedStartsAt && full.requestedEndsAt) {
        // Move to the requested time only if it is still free (same lock as new bookings).
        await lockStylist(tx, b.stylistId);
        const item = { kind: "service" as const, id: "", slug: "", name: full.itemName, durationMin: full.durationMin, priceRials: full.priceRials, serviceIds: [] };
        await assertSlotFree(tx, b.stylistId, item, full.requestedStartsAt, now, id);
        Object.assign(data, { startsAt: full.requestedStartsAt, endsAt: full.requestedEndsAt });
      }
      Object.assign(data, { requestedStartsAt: null, requestedEndsAt: null });
    }
    await tx.booking.update({ where: { id }, data });
    const reason = opts.reason?.trim().slice(0, 500) || (b.status === "RESCHEDULE_REQUESTED" && to === "AWAITING_APPOINTMENT" ? (opts.approveReschedule ? "زمان جدید تأیید شد" : "درخواست تغییر زمان رد شد") : null);
    await tx.bookingStatusHistory.create({ data: { bookingId: id, fromStatus: b.status, toStatus: to, actorId: actor.id, reason } });
    // Tell the other side(s); never the person who made the change.
    const { itemName } = await tx.booking.findUniqueOrThrow({ where: { id }, select: { itemName: true } });
    const body = `${itemName}: ${STATUS_LABELS[to]}`;
    await notify(
      tx,
      [
        { userId: b.customerId, type: "booking.status" as const, title: "وضعیت نوبت شما تغییر کرد", body, link: `/account/bookings/${id}` },
        { userId: b.stylistId, type: "booking.status" as const, title: "وضعیت نوبت تغییر کرد", body, link: `/stylist/bookings/${id}` },
      ].filter((n) => n.userId !== actor.id),
    );
    return { changed: true, from: b.status };
  }, TX_OPTS);
  if (result.changed)
    await audit({ action: "booking.status_changed", actorId: actor.id, targetType: "Booking", targetId: id, ip: actor.ip, meta: { from: result.from, to, reason: opts.reason ?? null } });
  // Completed + paid + commission configured -> stylist settlement (idempotent; never blocks the status change).
  if (result.changed && to === "COMPLETED") {
    await settleBookingSafely(id);
    await createDraftSafely(id); // portfolio DRAFT if it has before + after photos (never published without consent)
  }
  return result;
}

/** Customer asks for another time (checked against the policy and current availability). */
export async function requestReschedule(id: string, newStart: Date, actor: Actor, now = new Date()) {
  await db.$transaction(async (tx) => {
    const b = await lockBooking(tx, id);
    const party = b && partyFor(b, actor);
    if (!b || !party) throw new BookingError(NOT_FOUND);
    const settings = await getBookingSettings(tx);
    const check = checkTransition(b.status, "RESCHEDULE_REQUESTED", party, {
      now,
      startsAt: b.startsAt,
      customerChangeCutoffHours: settings.customerChangeCutoffHours,
      customerConfirmRequired: settings.customerConfirmRequired,
      afterPhotos: 0,
    });
    if (!check.ok) throw new BookingError(check.error);
    if (check.noop) throw new BookingError("برای این رزرو قبلاً درخواست تغییر زمان ثبت شده است.");
    const full = await tx.booking.findUniqueOrThrow({ where: { id } });
    const item = { kind: "service" as const, id: "", slug: "", name: full.itemName, durationMin: full.durationMin, priceRials: full.priceRials, serviceIds: [] };
    await lockStylist(tx, b.stylistId);
    await assertSlotFree(tx, b.stylistId, item, newStart, now, id);
    await tx.booking.update({ where: { id }, data: { status: "RESCHEDULE_REQUESTED", requestedStartsAt: newStart, requestedEndsAt: new Date(newStart.getTime() + full.durationMin * 60_000) } });
    await tx.bookingStatusHistory.create({ data: { bookingId: id, fromStatus: b.status, toStatus: "RESCHEDULE_REQUESTED", actorId: actor.id, reason: `زمان پیشنهادی: ${formatTehranDay(tehranDate(newStart))}، ساعت ${formatTehranTime(newStart)}` } });
    await notify(tx, { userId: b.stylistId, type: "booking.reschedule", title: "درخواست تغییر زمان نوبت", body: `${full.itemName}: ${formatTehranDay(tehranDate(newStart))}، ساعت ${formatTehranTime(newStart)}`, link: `/stylist/bookings/${id}` });
  }, TX_OPTS);
  await audit({ action: "booking.status_changed", actorId: actor.id, targetType: "Booking", targetId: id, ip: actor.ip, meta: { to: "RESCHEDULE_REQUESTED", requested: newStart.toISOString() } });
}

/** Admin: record a payment made at the salon (UNPAID -> PAID). Reason required; posts a MANUAL_PAYMENT ledger entry. */
export async function recordManualBookingPayment(id: string, reason: string, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new BookingError(NOT_FOUND);
  if (reason.trim().length < 3) throw new BookingError("دلیل یا توضیح پرداخت را وارد کنید.");
  const changed = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ paymentStatus: string; priceRials: bigint; status: string }[]>`SELECT paymentStatus, priceRials, status FROM Booking WHERE id = ${id} FOR UPDATE`;
    const b = rows[0];
    if (!b) throw new BookingError(NOT_FOUND);
    if (b.paymentStatus === "PAID") return false;
    if (b.paymentStatus !== "UNPAID") throw new BookingError("این رزرو در حال بازپرداخت است.");
    await postManualPayment(tx, { bookingId: id, amountRials: BigInt(b.priceRials), reason: reason.trim(), actorId: actor.id });
    await tx.booking.update({ where: { id }, data: { paymentStatus: "PAID" } });
    return true;
  }, TX_OPTS);
  if (changed) await audit({ action: "booking.payment_recorded", actorId: actor.id, targetType: "Booking", targetId: id, ip: actor.ip, meta: { to: "PAID", manual: true, reason } });
  if (changed) await settleBookingSafely(id);
}

/** Moves AWAITING_FINAL_CONFIRMATION bookings older than the setting to COMPLETED (off by default; for a cron job). */
export async function autoCompleteStale(now = new Date()) {
  const s = await getBookingSettings();
  if (!s.autoCompleteAfterHours) return 0;
  const cutoff = new Date(now.getTime() - s.autoCompleteAfterHours * 3_600_000);
  const stale = await db.booking.findMany({ where: { status: "AWAITING_FINAL_CONFIRMATION", updatedAt: { lt: cutoff } }, select: { id: true } });
  for (const { id } of stale)
    await db.$transaction(async (tx) => {
      const b = await lockBooking(tx, id);
      if (b?.status !== "AWAITING_FINAL_CONFIRMATION") return;
      await tx.booking.update({ where: { id }, data: { status: "COMPLETED" } });
      await tx.bookingStatusHistory.create({ data: { bookingId: id, fromStatus: "AWAITING_FINAL_CONFIRMATION", toStatus: "COMPLETED", reason: "تأیید خودکار پس از مهلت" } });
    });
  return stale.length;
}

// ---- Photos (private) ----

export const MAX_BOOKING_PHOTOS = 6;

/**
 * BEFORE: the customer (until the visit starts) or the assigned stylist/admin.
 * AFTER: the assigned stylist or an admin, while the visit is in progress or awaiting confirmation.
 */
export async function addBookingPhoto(id: string, kind: "BEFORE" | "AFTER", image: { file: File; alt: string }, actor: Actor) {
  const b = await db.booking.findUnique({ where: { id }, select: { customerId: true, stylistId: true, status: true, _count: { select: { photos: true } } } });
  const party = b && partyFor(b, actor);
  if (!b || !party) throw new BookingError(NOT_FOUND);
  if (kind === "AFTER" && party === "CUSTOMER") throw new BookingError("عکس «بعد» را آرایشگر بارگذاری می‌کند.");
  if (kind === "AFTER" && !["IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION"].includes(b.status)) throw new BookingError("عکس «بعد» فقط هنگام انجام کار قابل بارگذاری است.");
  if (kind === "BEFORE" && party === "CUSTOMER" && !["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED"].includes(b.status))
    throw new BookingError("بعد از شروع کار امکان افزودن عکس نیست.");
  if (b._count.photos >= MAX_BOOKING_PHOTOS) throw new BookingError(`حداکثر ${MAX_BOOKING_PHOTOS} عکس برای هر رزرو.`);
  const upload = await saveImageUpload(image.file, image.alt, actor, { visibility: "PRIVATE" });
  const photo = await db.bookingPhoto.create({ data: { bookingId: id, kind, uploadId: upload.id, uploadedById: actor.id } });
  await audit({ action: "booking.photo_added", actorId: actor.id, targetType: "Booking", targetId: id, ip: actor.ip, meta: { kind } });
  return photo;
}

/** Upload id of a booking photo, only if the viewer may see that booking. */
export async function photoUploadForViewer(photoId: string, v: Viewer) {
  const p = await db.bookingPhoto.findUnique({ where: { id: photoId }, select: { uploadId: true, booking: { select: { customerId: true, stylistId: true } } } });
  if (!p || !partyFor(p.booking, v)) return null;
  return p.uploadId;
}

// ---- Stylist schedule ----

function canEditSchedule(stylistId: string, actor: Actor) {
  if (actor.role === "SUPER_ADMIN" || (actor.role === "STYLIST" && actor.id === stylistId)) return;
  throw new BookingError("اجازه ویرایش این برنامه را ندارید.");
}
async function assertStylist(stylistId: string) {
  if (!(await db.user.findFirst({ where: { id: stylistId, role: "STYLIST", deletedAt: null }, select: { id: true } }))) throw new BookingError("آرایشگر پیدا نشد.");
}

/** Replaces the weekly hours and breaks (per weekday, Saturday = 0). */
export async function saveWeeklySchedule(stylistId: string, week: { working: MinuteRange[]; breaks: MinuteRange[] }[], actor: Actor) {
  canEditSchedule(stylistId, actor);
  await assertStylist(stylistId);
  if (week.length !== 7) throw new BookingError("برنامه هفتگی نامعتبر است.");
  for (const day of week) {
    const err = validateRanges(day.working) ?? validateRanges(day.breaks);
    if (err) throw new BookingError(err);
  }
  await db.$transaction([
    db.stylistWorkingHours.deleteMany({ where: { stylistId } }),
    db.stylistBreak.deleteMany({ where: { stylistId } }),
    db.stylistWorkingHours.createMany({ data: week.flatMap((d, weekday) => d.working.map((r) => ({ stylistId, weekday, ...r }))) }),
    db.stylistBreak.createMany({ data: week.flatMap((d, weekday) => d.breaks.map((r) => ({ stylistId, weekday, ...r }))) }),
  ]);
  await audit({ action: "booking.schedule_updated", actorId: actor.id, targetType: "User", targetId: stylistId, ip: actor.ip });
}

// ---- Unavailability (one-off time off + recurring blocks) ----
// Created under the same stylist row lock as bookings, so a booking and a block can never both slip
// into the same time: whichever commits second sees the other.

/** Bookings that still matter: not finished, not cancelled. */
const ACTIVE_STATUSES: BookingStatusName[] = ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "RESCHEDULE_REQUESTED", "IN_PROGRESS", "AWAITING_FINAL_CONFIRMATION"];
export const MAX_RECURRING_BLOCKS = 50;
type UnavailabilityOpts = { confirmConflicts?: boolean; now?: Date };

async function activeConflicts(tx: Tx, stylistId: string, overlaps: (iv: Interval) => boolean, now: Date) {
  const rows = await tx.booking.findMany({
    where: { stylistId, status: { in: ACTIVE_STATUSES }, OR: [{ endsAt: { gt: now } }, { requestedEndsAt: { gt: now } }] },
    orderBy: { startsAt: "asc" },
    select: { id: true, itemName: true, startsAt: true, endsAt: true, requestedStartsAt: true, requestedEndsAt: true },
  });
  return rows.filter((b) => overlaps({ start: b.startsAt, end: b.endsAt }) || (b.requestedStartsAt && b.requestedEndsAt && overlaps({ start: b.requestedStartsAt, end: b.requestedEndsAt })));
}

const conflictLabel = (b: { itemName: string; startsAt: Date }) => `${b.itemName} – ${formatTehranDay(tehranDate(b.startsAt))}، ساعت ${formatTehranTime(b.startsAt)}`;

/** Lock the stylist, find active bookings in the new block, refuse unless confirmed, create, tell the admins. */
async function createUnavailability<T>(stylistId: string, actor: Actor, opts: UnavailabilityOpts, overlaps: (iv: Interval) => boolean, create: (tx: Tx) => Promise<T>) {
  const now = opts.now ?? new Date();
  return db.$transaction(async (tx) => {
    await lockStylist(tx, stylistId); // same lock as createBooking
    const conflicts = await activeConflicts(tx, stylistId, overlaps, now);
    if (conflicts.length && !opts.confirmConflicts) throw new ScheduleConflictError(conflicts.map(conflictLabel));
    const created = await create(tx);
    if (conflicts.length) {
      const [admins, stylist] = await Promise.all([
        tx.user.findMany({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, select: { id: true } }),
        tx.user.findUniqueOrThrow({ where: { id: stylistId }, select: { name: true } }),
      ]);
      const list = conflicts.slice(0, 3).map(conflictLabel).join("؛ ") + (conflicts.length > 3 ? "؛ …" : "");
      await notify(
        tx,
        admins
          .filter((a) => a.id !== actor.id)
          .map((a) => ({
            userId: a.id,
            type: "schedule.conflict" as const,
            title: "زمان عدم حضور با نوبت‌های فعال تداخل دارد",
            body: `${stylist.name}: ${conflicts.length} نوبت فعال در زمان عدم حضور (${list}). نوبت‌ها لغو نشده‌اند.`,
            link: `/admin/schedules?stylist=${stylistId}`,
          })),
      );
    }
    return { created, conflicts: conflicts.length };
  }, TX_OPTS);
}

export async function addTimeOff(stylistId: string, range: { startsAt: Date; endsAt: Date; reason: string | null }, actor: Actor, opts: UnavailabilityOpts = {}) {
  canEditSchedule(stylistId, actor);
  await assertStylist(stylistId);
  if (range.endsAt <= range.startsAt) throw new BookingError("پایان بازه باید بعد از شروع آن باشد.");
  if (range.endsAt.getTime() - range.startsAt.getTime() > 90 * 24 * 3_600_000) throw new BookingError("هر بازه حداکثر ۹۰ روز.");
  const iv = { start: range.startsAt, end: range.endsAt };
  const { created, conflicts } = await createUnavailability(stylistId, actor, opts, (b) => b.start < iv.end && iv.start < b.end, (tx) => tx.stylistTimeOff.create({ data: { stylistId, ...range } }));
  await audit({ action: "booking.schedule_updated", actorId: actor.id, targetType: "User", targetId: stylistId, ip: actor.ip, meta: { timeOff: "added", conflicts } });
  return created;
}

export async function removeTimeOff(timeOffId: string, actor: Actor) {
  const t = await db.stylistTimeOff.findUnique({ where: { id: timeOffId } });
  if (!t) return;
  canEditSchedule(t.stylistId, actor);
  await db.stylistTimeOff.delete({ where: { id: timeOffId } });
  await audit({ action: "booking.schedule_updated", actorId: actor.id, targetType: "User", targetId: t.stylistId, ip: actor.ip, meta: { timeOff: "removed" } });
}

export async function addRecurringBlock(stylistId: string, rule: RecurringRule & { note: string | null }, actor: Actor, opts: UnavailabilityOpts = {}) {
  canEditSchedule(stylistId, actor);
  await assertStylist(stylistId);
  const err = validateRule(rule);
  if (err) throw new BookingError(err);
  for (const d of [rule.startDate, rule.endDate]) if (d !== null && !isDateString(d)) throw new BookingError("تاریخ نامعتبر است.");
  if ((await db.stylistRecurringBlock.count({ where: { stylistId } })) >= MAX_RECURRING_BLOCKS) throw new BookingError(`حداکثر ${MAX_RECURRING_BLOCKS} زمان تکراری برای هر آرایشگر.`);
  const data = {
    stylistId,
    kind: rule.kind,
    startMin: rule.startMin,
    endMin: rule.endMin,
    weekdays: rule.kind === "WEEKLY" ? rule.weekdays : 0,
    monthDay: rule.kind === "MONTHLY_DAY" ? rule.monthDay : null,
    monthWeek: rule.kind === "MONTHLY_WEEKDAY" ? rule.monthWeek : null,
    monthWeekday: rule.kind === "MONTHLY_WEEKDAY" ? rule.monthWeekday : null,
    startDate: rule.startDate,
    endDate: rule.endDate,
    note: rule.note?.trim().slice(0, 200) || null,
    createdById: actor.id,
  };
  const { created, conflicts } = await createUnavailability(stylistId, actor, opts, (iv) => ruleOverlaps(data, iv, tehranDate), (tx) => tx.stylistRecurringBlock.create({ data }));
  await audit({ action: "booking.schedule_updated", actorId: actor.id, targetType: "User", targetId: stylistId, ip: actor.ip, meta: { recurringBlock: "added", kind: rule.kind, conflicts } });
  return created;
}

/** Deletes a recurring block: only its own stylist or an admin. */
export async function removeRecurringBlock(id: string, actor: Actor) {
  const b = await db.stylistRecurringBlock.findUnique({ where: { id } });
  if (!b) return;
  canEditSchedule(b.stylistId, actor);
  await db.stylistRecurringBlock.delete({ where: { id } });
  await audit({ action: "booking.schedule_updated", actorId: actor.id, targetType: "User", targetId: b.stylistId, ip: actor.ip, meta: { recurringBlock: "removed" } });
}

export async function getSchedule(stylistId: string) {
  const today = tehranDate(new Date());
  const [working, breaks, timeOff, recurring] = await Promise.all([
    db.stylistWorkingHours.findMany({ where: { stylistId }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] }),
    db.stylistBreak.findMany({ where: { stylistId }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] }),
    db.stylistTimeOff.findMany({ where: { stylistId, endsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } }),
    db.stylistRecurringBlock.findMany({ where: { stylistId, OR: [{ endDate: null }, { endDate: { gte: today } }] }, orderBy: { createdAt: "asc" } }),
  ]);
  return { working, breaks, timeOff, recurring };
}

/** Next bookable dates (Tehran) within the horizon. */
export async function bookableDates(now = new Date()) {
  const s = await getBookingSettings();
  const first = tehranDate(now);
  return Array.from({ length: s.horizonDays + 1 }, (_, i) => addDays(first, i));
}
