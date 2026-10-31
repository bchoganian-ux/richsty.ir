import { toPersianDigits } from "@/lib/format";

// Booking state machine: the ONLY place that decides which status changes are allowed.
// Every change goes through `checkTransition`; the service applies it in a locked transaction.

export const BOOKING_STATUSES = [
  "PENDING_STYLIST_REVIEW",
  "AWAITING_APPOINTMENT",
  "REJECTED",
  "IN_PROGRESS",
  "RESCHEDULE_REQUESTED",
  "NO_SHOW",
  "CANCELLED",
  "AWAITING_FINAL_CONFIRMATION",
  "COMPLETED",
] as const;
export type BookingStatusName = (typeof BOOKING_STATUSES)[number];

export const STATUS_LABELS: Record<BookingStatusName, string> = {
  PENDING_STYLIST_REVIEW: "در انتظار تأیید آرایشگر",
  AWAITING_APPOINTMENT: "تأییدشده، در انتظار نوبت",
  REJECTED: "ردشده",
  IN_PROGRESS: "در حال انجام",
  RESCHEDULE_REQUESTED: "درخواست تغییر زمان",
  NO_SHOW: "عدم حضور",
  CANCELLED: "لغوشده",
  AWAITING_FINAL_CONFIRMATION: "در انتظار تأیید نهایی مشتری",
  COMPLETED: "انجام‌شده",
};

/** Statuses that hold the stylist's time (cancelled/rejected free the slot). */
export const BLOCKING_STATUSES: BookingStatusName[] = ["PENDING_STYLIST_REVIEW", "AWAITING_APPOINTMENT", "IN_PROGRESS", "RESCHEDULE_REQUESTED", "AWAITING_FINAL_CONFIRMATION", "COMPLETED", "NO_SHOW"];
export const FINAL_STATUSES: BookingStatusName[] = ["REJECTED", "NO_SHOW", "CANCELLED", "COMPLETED"];

/** Who the acting user is for this booking. */
export type Party = "CUSTOMER" | "STYLIST" | "ADMIN";

export type TransitionContext = {
  now: Date;
  startsAt: Date;
  customerChangeCutoffHours: number;
  customerConfirmRequired: boolean;
  afterPhotos: number;
  reason?: string | null;
};

type Rule = {
  from: BookingStatusName;
  to: BookingStatusName;
  parties: Party[];
  /** Extra condition; returns an error message (Persian) or null. */
  check?: (party: Party, c: TransitionContext) => string | null;
  reasonRequired?: boolean;
  label: string;
};

const ARRIVAL_WINDOW_MIN = 60; // stylist can mark "arrived" from 60 minutes before the start

/** Customers may cancel/reschedule only until the cutoff; admins always may. Later = contact the salon (no automatic fee). */
const withinPolicy = (party: Party, c: TransitionContext) =>
  party === "ADMIN" || c.now.getTime() <= c.startsAt.getTime() - c.customerChangeCutoffHours * 3_600_000
    ? null
    : `تغییر یا لغو تا ${toPersianDigits(String(c.customerChangeCutoffHours))} ساعت قبل از نوبت ممکن است. برای تغییر با مجموعه تماس بگیرید.`;
const needsAfterPhoto = (_p: Party, c: TransitionContext) => (c.afterPhotos > 0 ? null : "ابتدا حداقل یک عکس «بعد» بارگذاری کنید.");

export const TRANSITIONS: Rule[] = [
  { from: "PENDING_STYLIST_REVIEW", to: "AWAITING_APPOINTMENT", parties: ["STYLIST", "ADMIN"], label: "تأیید رزرو" },
  { from: "PENDING_STYLIST_REVIEW", to: "REJECTED", parties: ["STYLIST", "ADMIN"], reasonRequired: true, label: "رد رزرو" },
  { from: "PENDING_STYLIST_REVIEW", to: "CANCELLED", parties: ["CUSTOMER", "ADMIN"], check: withinPolicy, label: "لغو رزرو" },
  {
    from: "AWAITING_APPOINTMENT",
    to: "IN_PROGRESS",
    parties: ["STYLIST", "ADMIN"],
    check: (_p, c) => (c.now.getTime() >= c.startsAt.getTime() - ARRIVAL_WINDOW_MIN * 60_000 ? null : "ثبت حضور از یک ساعت قبل از نوبت ممکن است."),
    label: "ثبت حضور مشتری",
  },
  { from: "AWAITING_APPOINTMENT", to: "CANCELLED", parties: ["CUSTOMER", "ADMIN"], check: withinPolicy, label: "لغو رزرو" },
  { from: "AWAITING_APPOINTMENT", to: "RESCHEDULE_REQUESTED", parties: ["CUSTOMER", "ADMIN"], check: withinPolicy, label: "درخواست تغییر زمان" },
  {
    from: "AWAITING_APPOINTMENT",
    to: "NO_SHOW",
    parties: ["STYLIST", "ADMIN"],
    check: (_p, c) => (c.now.getTime() >= c.startsAt.getTime() ? null : "عدم حضور فقط بعد از زمان شروع نوبت ثبت می‌شود."),
    reasonRequired: false,
    label: "ثبت عدم حضور",
  },
  { from: "RESCHEDULE_REQUESTED", to: "AWAITING_APPOINTMENT", parties: ["STYLIST", "ADMIN"], label: "پاسخ به درخواست تغییر زمان" },
  { from: "RESCHEDULE_REQUESTED", to: "CANCELLED", parties: ["CUSTOMER", "ADMIN"], check: withinPolicy, label: "لغو رزرو" },
  {
    from: "IN_PROGRESS",
    to: "AWAITING_FINAL_CONFIRMATION",
    parties: ["STYLIST", "ADMIN"],
    check: (p, c) => (c.customerConfirmRequired ? needsAfterPhoto(p, c) : "تأیید نهایی مشتری در تنظیمات غیرفعال است."),
    label: "ارسال برای تأیید نهایی مشتری",
  },
  {
    from: "IN_PROGRESS",
    to: "COMPLETED",
    parties: ["STYLIST", "ADMIN"],
    check: (p, c) => (c.customerConfirmRequired && p !== "ADMIN" ? "این نوبت باید توسط مشتری تأیید نهایی شود." : needsAfterPhoto(p, c)),
    label: "اتمام کار",
  },
  { from: "AWAITING_FINAL_CONFIRMATION", to: "COMPLETED", parties: ["CUSTOMER", "ADMIN"], label: "تأیید نهایی" },
];

export type TransitionCheck = { ok: true; rule: Rule; noop: false } | { ok: true; noop: true } | { ok: false; error: string };

/**
 * Can `party` move a booking from `from` to `to`? Repeating a change that already happened
 * (from === to) is a no-op success, so double-clicks and retries are idempotent.
 */
export function checkTransition(from: BookingStatusName, to: BookingStatusName, party: Party, c: TransitionContext): TransitionCheck {
  if (from === to) return { ok: true, noop: true };
  const rule = TRANSITIONS.find((r) => r.from === from && r.to === to);
  if (!rule) return { ok: false, error: "این تغییر وضعیت مجاز نیست." };
  if (!rule.parties.includes(party)) return { ok: false, error: "شما اجازه این تغییر وضعیت را ندارید." };
  if (rule.reasonRequired && !c.reason?.trim()) return { ok: false, error: "دلیل را وارد کنید." };
  const err = rule.check?.(party, c);
  if (err) return { ok: false, error: err };
  return { ok: true, rule, noop: false };
}

/** Transitions this party could try from the current status (for showing buttons). */
export function availableTransitions(from: BookingStatusName, party: Party) {
  return TRANSITIONS.filter((r) => r.from === from && r.parties.includes(party));
}

/** Status of a new booking, per settings. */
export function initialStatus(stylistApprovalRequired: boolean): BookingStatusName {
  return stylistApprovalRequired ? "PENDING_STYLIST_REVIEW" : "AWAITING_APPOINTMENT";
}

/** Booking payment status labels (shared by server and client components). */
export const PAYMENT_LABELS = { UNPAID: "پرداخت‌نشده", PAID: "پرداخت‌شده", REFUND_PENDING: "در انتظار بازپرداخت", REFUNDED: "بازپرداخت‌شده" } as const;
