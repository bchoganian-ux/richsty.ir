import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { saveImageUpload } from "@/lib/uploads/service";
import { adminIds, notify, type NotifyInput } from "@/lib/notifications/service";
import type { Prisma } from "@/generated/prisma/client";
import { can, ticketParty, TICKET_STATUS_LABELS, type TicketAction, type TicketParty, type TicketPriorityName, type TicketStatusName, type Viewer } from "./access";

export class TicketError extends Error {}
const NOT_FOUND = "تیکت پیدا نشد.";
export const MAX_ATTACHMENTS = 10;
type Actor = Viewer & { ip?: string | null };
type Tx = Prisma.TransactionClient;

/** Ticket + the viewer's party. The booking's CURRENT stylist is read on every call. */
async function load(id: string, v: Viewer, client: Tx | typeof db = db) {
  const t = await client.ticket.findUnique({ where: { id }, include: { booking: { select: { stylistId: true } } } });
  if (!t) return null;
  const party = ticketParty({ customerId: t.customerId, bookingStylistId: t.booking?.stylistId ?? null }, v);
  return party ? { t, party } : null;
}

function ensure(party: TicketParty, action: TicketAction, t: { status: TicketStatusName; closedAt: Date | null }) {
  if (!can(party, action, t)) throw new TicketError("این کار در وضعیت فعلی تیکت مجاز نیست.");
}

const linkFor = (party: "CUSTOMER" | "STYLIST" | "ADMIN", id: string) => (party === "CUSTOMER" ? `/account/tickets/${id}` : party === "STYLIST" ? `/stylist/tickets/${id}` : `/admin/tickets/${id}`);

// ---- Create ----

export type CreateTicketInput = { subject: string; description: string; categoryId: string | null; bookingId: string | null; orderId: string | null; productId: string | null };

/** Customers only. Related booking/order must be the customer's own; product must exist. */
export async function createTicket(input: CreateTicketInput, actor: Actor, attachment?: File | null) {
  if (actor.role !== "CUSTOMER") throw new TicketError("ثبت تیکت فقط برای مشتری‌ها است.");
  const related = [input.bookingId, input.orderId, input.productId].filter(Boolean).length;
  if (related > 1) throw new TicketError("فقط یک مورد مرتبط انتخاب کنید.");
  if (input.bookingId && !(await db.booking.findFirst({ where: { id: input.bookingId, customerId: actor.id }, select: { id: true } }))) throw new TicketError("نوبت پیدا نشد.");
  if (input.orderId && !(await db.order.findFirst({ where: { id: input.orderId, customerId: actor.id }, select: { id: true } }))) throw new TicketError("سفارش پیدا نشد.");
  if (input.productId && !(await db.product.findFirst({ where: { id: input.productId }, select: { id: true } }))) throw new TicketError("محصول پیدا نشد.");
  if (input.categoryId && !(await db.ticketCategory.findFirst({ where: { id: input.categoryId, isActive: true }, select: { id: true } }))) throw new TicketError("دسته نامعتبر است.");
  const upload = attachment ? await saveImageUpload(attachment, "پیوست تیکت", actor, { visibility: "PRIVATE" }) : null;
  const ticket = await db.$transaction(async (tx) => {
    const t = await tx.ticket.create({ data: { ...input, customerId: actor.id, status: "OPEN" } });
    await tx.ticketEvent.create({ data: { ticketId: t.id, actorId: actor.id, type: "CREATED", toValue: "OPEN" } });
    if (upload) await tx.ticketAttachment.create({ data: { ticketId: t.id, uploadId: upload.id, uploadedById: actor.id } });
    // Routing: a booking ticket goes to that booking's stylist; everything else to the admin queue.
    const stylistId = t.bookingId ? (await tx.booking.findUniqueOrThrow({ where: { id: t.bookingId }, select: { stylistId: true } })).stylistId : null;
    const to: NotifyInput[] = stylistId
      ? [{ userId: stylistId, type: "ticket.created", title: "تیکت جدید درباره نوبت شما", body: t.subject, link: linkFor("STYLIST", t.id) }]
      : (await adminIds(tx)).map((userId) => ({ userId, type: "ticket.created" as const, title: "تیکت جدید", body: t.subject, link: linkFor("ADMIN", t.id) }));
    await notify(tx, to);
    return t;
  });
  await audit({ action: "ticket.created", actorId: actor.id, targetType: "Ticket", targetId: ticket.id, ip: actor.ip });
  return ticket;
}

// ---- Reply / internal note ----

/** Public reply (status follows: customer → awaiting staff, staff → awaiting customer) or staff-only internal note. */
export async function replyToTicket(id: string, body: string, actor: Actor, opts: { internal?: boolean; attachment?: File | null } = {}) {
  const found = await load(id, actor);
  if (!found) throw new TicketError(NOT_FOUND);
  const { t, party } = found;
  ensure(party, opts.internal ? "internalNote" : "reply", t);
  if (opts.attachment && (await db.ticketAttachment.count({ where: { ticketId: id } })) >= MAX_ATTACHMENTS) throw new TicketError(`حداکثر ${MAX_ATTACHMENTS} پیوست برای هر تیکت.`);
  const upload = opts.attachment ? await saveImageUpload(opts.attachment, "پیوست تیکت", actor, { visibility: "PRIVATE" }) : null;
  await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ status: TicketStatusName }[]>`SELECT status FROM Ticket WHERE id = ${id} FOR UPDATE`;
    const status = rows[0]?.status;
    if (!status || !can(party, opts.internal ? "internalNote" : "reply", { status, closedAt: t.closedAt })) throw new TicketError("این کار در وضعیت فعلی تیکت مجاز نیست.");
    const msg = await tx.ticketMessage.create({ data: { ticketId: id, authorId: actor.id, body, isInternal: !!opts.internal } });
    if (upload) await tx.ticketAttachment.create({ data: { ticketId: id, messageId: msg.id, uploadId: upload.id, uploadedById: actor.id } });
    let next: TicketStatusName = status;
    if (!opts.internal) next = party === "CUSTOMER" ? "AWAITING_STAFF" : "AWAITING_CUSTOMER";
    await tx.ticket.update({ where: { id }, data: { lastActivityAt: new Date(), ...(next !== status ? { status: next } : {}) } });
    if (next !== status) await tx.ticketEvent.create({ data: { ticketId: id, actorId: actor.id, type: "STATUS", fromValue: status, toValue: next } });
    // Notify the other participants. Internal notes go to staff only.
    const stylistId = t.bookingId ? (await tx.booking.findUniqueOrThrow({ where: { id: t.bookingId }, select: { stylistId: true } })).stylistId : null;
    const list: NotifyInput[] = [];
    if (!opts.internal) list.push({ userId: t.customerId, type: "ticket.reply", title: "پاسخ جدید به تیکت شما", body: t.subject, link: linkFor("CUSTOMER", id) });
    if (stylistId) list.push({ userId: stylistId, type: "ticket.reply", title: opts.internal ? "یادداشت داخلی جدید" : "پیام جدید در تیکت", body: t.subject, link: linkFor("STYLIST", id) });
    if (t.assignedToId) list.push({ userId: t.assignedToId, type: "ticket.reply", title: "پیام جدید در تیکت", body: t.subject, link: linkFor("ADMIN", id) });
    else if (!stylistId && party === "CUSTOMER") for (const a of await adminIds(tx)) list.push({ userId: a, type: "ticket.reply", title: "پیام جدید در تیکت", body: t.subject, link: linkFor("ADMIN", id) });
    await notify(tx, list.filter((n) => n.userId !== actor.id));
  });
  await audit({ action: opts.internal ? "ticket.internal_note" : "ticket.replied", actorId: actor.id, targetType: "Ticket", targetId: id, ip: actor.ip });
}

// ---- Status, assignment, priority, category ----

const STATUS_ACTION: Partial<Record<TicketStatusName, TicketAction>> = { CLOSED: "close", RESOLVED: "resolve", ARCHIVED: "archive" };

/** Close/reopen/resolve/archive or (admin) any status. Repeating the current status is a no-op. */
export async function changeTicketStatus(id: string, to: TicketStatusName, actor: Actor) {
  const found = await load(id, actor);
  if (!found) throw new TicketError(NOT_FOUND);
  const { t, party } = found;
  if (t.status === to) return false;
  const reopening = (t.status === "RESOLVED" || t.status === "CLOSED") && (to === "OPEN" || to === "AWAITING_STAFF");
  const action: TicketAction = reopening ? "reopen" : (STATUS_ACTION[to] ?? "setStatus");
  ensure(party, action, t);
  if (to === "ARCHIVED" && !can(party, "archive", t)) throw new TicketError("فقط تیکت حل‌شده یا بسته را می‌توان بایگانی کرد.");
  const changed = await db.$transaction(async (tx) => {
    const r = await tx.ticket.updateMany({ where: { id, status: t.status }, data: { status: to, lastActivityAt: new Date(), closedAt: to === "CLOSED" ? new Date() : reopening ? null : undefined } });
    if (!r.count) return false;
    await tx.ticketEvent.create({ data: { ticketId: id, actorId: actor.id, type: "STATUS", fromValue: t.status, toValue: to } });
    if (party !== "CUSTOMER" && to !== "ARCHIVED")
      await notify(tx, { userId: t.customerId, type: "ticket.status", title: "وضعیت تیکت شما تغییر کرد", body: `${t.subject}: ${TICKET_STATUS_LABELS[to]}`, link: linkFor("CUSTOMER", id) });
    return true;
  });
  if (changed && party === "ADMIN") await audit({ action: "ticket.status_changed", actorId: actor.id, targetType: "Ticket", targetId: id, ip: actor.ip, meta: { from: t.status, to } });
  return changed;
}

/** Admin: assign to an active admin (or unassign with null). */
export async function assignTicket(id: string, assigneeId: string | null, actor: Actor) {
  const found = await load(id, actor);
  if (!found) throw new TicketError(NOT_FOUND);
  ensure(found.party, "assign", found.t);
  if (assigneeId && !(await db.user.findFirst({ where: { id: assigneeId, role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, select: { id: true } }))) throw new TicketError("فقط مدیران فعال قابل انتخاب‌اند.");
  if (found.t.assignedToId === assigneeId) return;
  await db.$transaction(async (tx) => {
    await tx.ticket.update({ where: { id }, data: { assignedToId: assigneeId } });
    await tx.ticketEvent.create({ data: { ticketId: id, actorId: actor.id, type: "ASSIGN", fromValue: found.t.assignedToId, toValue: assigneeId } });
    if (assigneeId && assigneeId !== actor.id) await notify(tx, { userId: assigneeId, type: "ticket.created", title: "تیکتی به شما سپرده شد", body: found.t.subject, link: linkFor("ADMIN", id) });
  });
  await audit({ action: "ticket.assigned", actorId: actor.id, targetType: "Ticket", targetId: id, ip: actor.ip, meta: { to: assigneeId } });
}

export async function setTicketMeta(id: string, input: { priority?: TicketPriorityName; categoryId?: string | null }, actor: Actor) {
  const found = await load(id, actor);
  if (!found) throw new TicketError(NOT_FOUND);
  ensure(found.party, "setPriority", found.t);
  if (input.categoryId && !(await db.ticketCategory.findUnique({ where: { id: input.categoryId }, select: { id: true } }))) throw new TicketError("دسته نامعتبر است.");
  await db.$transaction(async (tx) => {
    await tx.ticket.update({ where: { id }, data: { ...(input.priority ? { priority: input.priority } : {}), ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}) } });
    if (input.priority && input.priority !== found.t.priority) await tx.ticketEvent.create({ data: { ticketId: id, actorId: actor.id, type: "PRIORITY", fromValue: found.t.priority, toValue: input.priority } });
    if (input.categoryId !== undefined && input.categoryId !== found.t.categoryId) await tx.ticketEvent.create({ data: { ticketId: id, actorId: actor.id, type: "CATEGORY", fromValue: found.t.categoryId, toValue: input.categoryId } });
  });
}

// ---- Reading ----

/** Ticket for the viewer (null = not found / no access). Internal notes and their attachments only for staff. */
export async function getTicketForViewer(id: string, v: Viewer) {
  const found = await load(id, v);
  if (!found) return null;
  const staff = can(found.party, "viewInternal", found.t);
  const ticket = await db.ticket.findUniqueOrThrow({
    where: { id },
    include: {
      category: { select: { name: true } },
      customer: { select: { name: true } },
      assignedTo: { select: { id: true, name: true } },
      booking: { select: { id: true, itemName: true, startsAt: true, stylist: { select: { name: true } } } },
      order: { select: { id: true } },
      product: { select: { name: true, slug: true } },
      messages: {
        where: staff ? {} : { isInternal: false },
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, isInternal: true, createdAt: true, author: { select: { name: true, role: true } }, attachments: { select: { id: true } } },
      },
      attachments: { where: { messageId: null }, select: { id: true } },
      events: { orderBy: { createdAt: "asc" }, select: { id: true, type: true, fromValue: true, toValue: true, createdAt: true, actor: { select: { name: true } } } },
    },
  });
  return { ticket, party: found.party };
}

/** Upload id of an attachment, only if the viewer may see its message (internal → staff only). */
export async function attachmentUploadForViewer(attachmentId: string, v: Viewer) {
  const a = await db.ticketAttachment.findUnique({ where: { id: attachmentId }, select: { uploadId: true, ticketId: true, message: { select: { isInternal: true } } } });
  if (!a) return null;
  const found = await load(a.ticketId, v);
  if (!found) return null;
  if (a.message?.isInternal && !can(found.party, "viewInternal", found.t)) return null;
  return a.uploadId;
}

// ---- Categories (admin) ----

export async function saveTicketCategory(input: { id?: string; name: string; description: string | null; isActive: boolean }, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new TicketError("فقط مدیر.");
  const c = input.id
    ? await db.ticketCategory.update({ where: { id: input.id }, data: { name: input.name, description: input.description, isActive: input.isActive } })
    : await db.ticketCategory.create({ data: { name: input.name, description: input.description, isActive: input.isActive, sortOrder: (await db.ticketCategory.count()) } });
  await audit({ action: "ticket.category_saved", actorId: actor.id, targetType: "TicketCategory", targetId: c.id, ip: actor.ip, meta: { name: c.name, isActive: c.isActive } });
  return c;
}
