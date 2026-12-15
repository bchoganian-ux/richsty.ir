// Ticket permissions: who may do what, as one pure function (tested as a matrix).
// The caller must load the ticket's CURRENT booking stylist on every request (see service.ts),
// so when a booking is reassigned, ticket access moves with it.

export const TICKET_STATUSES = ["OPEN", "AWAITING_CUSTOMER", "AWAITING_STAFF", "RESOLVED", "CLOSED", "ARCHIVED"] as const;
export type TicketStatusName = (typeof TICKET_STATUSES)[number];
export const TICKET_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
export type TicketPriorityName = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUS_LABELS: Record<TicketStatusName, string> = {
  OPEN: "باز",
  AWAITING_CUSTOMER: "در انتظار پاسخ مشتری",
  AWAITING_STAFF: "در انتظار پاسخ مجموعه",
  RESOLVED: "حل‌شده",
  CLOSED: "بسته‌شده",
  ARCHIVED: "بایگانی‌شده",
};
export const TICKET_PRIORITY_LABELS: Record<TicketPriorityName, string> = { LOW: "کم", NORMAL: "عادی", HIGH: "زیاد", URGENT: "فوری" };

export type TicketParty = "CUSTOMER" | "STYLIST" | "ADMIN";
export type Viewer = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER" };
export type TicketAccessInfo = { customerId: string; bookingStylistId: string | null };

/** The viewer's role on this ticket, or null (no access → treated as "not found"). */
export function ticketParty(t: TicketAccessInfo, v: Viewer): TicketParty | null {
  if (v.role === "SUPER_ADMIN") return "ADMIN";
  if (v.role === "CUSTOMER" && t.customerId === v.id) return "CUSTOMER";
  if (v.role === "STYLIST" && t.bookingStylistId !== null && t.bookingStylistId === v.id) return "STYLIST";
  return null;
}

export type TicketAction = "view" | "reply" | "internalNote" | "viewInternal" | "close" | "reopen" | "resolve" | "setStatus" | "assign" | "setPriority" | "setCategory" | "archive";

export const REOPEN_DAYS = 30;
const DAY = 86_400_000;

/** Pure permission check. `closedAt` is used for the customer's reopen window. */
export function can(party: TicketParty, action: TicketAction, t: { status: TicketStatusName; closedAt: Date | null }, now = new Date()): boolean {
  const archived = t.status === "ARCHIVED";
  const finished = t.status === "CLOSED" || archived;
  switch (action) {
    case "view":
      return true;
    case "reply":
      return !finished;
    case "internalNote":
      return party !== "CUSTOMER" && !archived;
    case "viewInternal":
      return party !== "CUSTOMER";
    case "close":
      return (party === "CUSTOMER" || party === "ADMIN") && !finished;
    case "reopen":
      if (party === "STYLIST" || archived) return false;
      if (t.status !== "RESOLVED" && t.status !== "CLOSED") return false;
      return party === "ADMIN" || !t.closedAt || now.getTime() - t.closedAt.getTime() <= REOPEN_DAYS * DAY;
    case "resolve":
      return party !== "CUSTOMER" && !finished && t.status !== "RESOLVED";
    case "archive":
      return party === "ADMIN" && (t.status === "RESOLVED" || t.status === "CLOSED");
    case "setStatus":
    case "assign":
    case "setPriority":
    case "setCategory":
      return party === "ADMIN" && !archived;
  }
}
