"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PORTFOLIO_TAG } from "@/lib/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole, assertUser } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { UploadError } from "@/lib/uploads/validate";
import { altSchema, fileFromForm } from "@/lib/cms/content-schema";
import { toAsciiDigits } from "@/lib/validation";
import { BOOKING_STATUSES } from "./state-machine";
import { fromTehran, hhmmToMinutes, isDateString } from "./time";
import * as svc from "./service";
import { setConsent } from "@/lib/portfolio/service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const FIX_ERRORS = "لطفاً خطاهای فرم را برطرف کنید.";
const idSchema = z.string().min(1).max(40);
const isoSchema = z.iso.datetime().transform((v) => new Date(v));

async function who(roles?: readonly ("SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER")[]) {
  const u = roles ? await assertRole(roles) : await assertUser();
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip };
}
function failure(e: unknown, fileField?: string): FormState {
  if (e instanceof UploadError) return { error: FIX_ERRORS, fieldErrors: fileField ? { [fileField]: e.message } : {} };
  if (e instanceof svc.ScheduleConflictError) return { error: e.message, conflicts: e.conflicts };
  if (e instanceof svc.BookingError) return { error: e.message };
  logger.error("booking action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(PORTFOLIO_TAG); // cached public reads (src/lib/public-cache.ts)
};

function readImage(fd: FormData) {
  const file = fileFromForm(fd, "photo");
  if (!file) return { image: null };
  const alt = altSchema.safeParse(fd.get("photoAlt") ?? "");
  if (!alt.success) return { error: { photoAlt: alt.error.issues[0].message } };
  return { image: { file, alt: alt.data } };
}

// ---- Customer: create booking ----

export async function createBookingAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  if (!(await rateLimit(`booking:user:${me.id}`, 10, 60 * 60 * 1000)).ok) return { error: "تعداد درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید." };
  const parsed = z
    .object({
      serviceId: z.string().max(40).optional(),
      packageId: z.string().max(40).optional(),
      stylistId: idSchema,
      startsAt: isoSchema,
      note: z.string().trim().max(1000, "یادداشت طولانی است.").transform((v) => v || null),
    })
    .safeParse({
      serviceId: (fd.get("serviceId") as string) || undefined,
      packageId: (fd.get("packageId") as string) || undefined,
      stylistId: fd.get("stylistId"),
      startsAt: fd.get("startsAt"),
      note: String(fd.get("note") ?? ""),
    });
  if (!parsed.success) {
    const fe = fieldErrors(parsed.error.issues);
    return { error: fe.startsAt ? "یک زمان را انتخاب کنید." : FIX_ERRORS, fieldErrors: fe };
  }
  const img = readImage(fd);
  if (img.error) return { error: FIX_ERRORS, fieldErrors: img.error };
  let id: string;
  try {
    id = (await svc.createBooking({ ...parsed.data, customerNote: parsed.data.note }, me)).id;
  } catch (e) {
    return failure(e);
  }
  let photoFailed = false;
  if (img.image) {
    try {
      await svc.addBookingPhoto(id, "BEFORE", img.image, me);
    } catch (e) {
      photoFailed = true;
      if (!(e instanceof UploadError || e instanceof svc.BookingError)) logger.error("booking photo failed", { error: e });
    }
  }
  // Publication consent is a separate, explicit opt-in (unchecked by default).
  if (fd.get("portfolioConsent") === "on") {
    try {
      await setConsent(id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, me);
    } catch (e) {
      logger.error("consent at booking failed", { error: e });
    }
  }
  refresh();
  redirect(`/account/bookings/${id}${photoFailed ? "?photo=failed" : ""}`);
}

// ---- Status changes (customer / stylist / admin, decided by the state machine) ----

export async function changeBookingStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who();
  const parsed = z
    .object({ id: idSchema, to: z.enum(BOOKING_STATUSES), reason: z.string().trim().max(500).optional(), approve: z.enum(["1", "0"]).optional() })
    .safeParse({ id: fd.get("id"), to: fd.get("to"), reason: (fd.get("reason") as string) ?? undefined, approve: (fd.get("approve") as string) || undefined });
  if (!parsed.success) return { error: FAILED };
  try {
    const r = await svc.changeStatus(parsed.data.id, parsed.data.to, me, { reason: parsed.data.reason ?? null, approveReschedule: parsed.data.approve === "1" });
    refresh();
    return ok(r.changed ? "وضعیت رزرو به‌روز شد." : "این تغییر قبلاً ثبت شده بود.");
  } catch (e) {
    return failure(e);
  }
}

export async function requestRescheduleAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  const parsed = z.object({ id: idSchema, startsAt: isoSchema }).safeParse({ id: fd.get("id"), startsAt: fd.get("startsAt") });
  if (!parsed.success) return { error: "یک زمان را انتخاب کنید." };
  try {
    await svc.requestReschedule(parsed.data.id, parsed.data.startsAt, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/account/bookings/${parsed.data.id}`);
}

export async function addBookingPhotoAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who();
  const id = idSchema.safeParse(fd.get("id"));
  const kind = z.enum(["BEFORE", "AFTER"]).safeParse(fd.get("kind"));
  if (!id.success || !kind.success) return { error: FAILED };
  const img = readImage(fd);
  if (img.error || !img.image) return { error: FIX_ERRORS, fieldErrors: img.error ?? { photo: "عکس را انتخاب کنید." } };
  try {
    await svc.addBookingPhoto(id.data, kind.data, img.image, me);
  } catch (e) {
    return failure(e, "photo");
  }
  refresh();
  return ok("عکس اضافه شد.");
}

/** Admin records a payment made at the salon (reason required; creates a ledger entry). */
export async function recordManualPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.recordManualBookingPayment(id.data, String(fd.get("reason") ?? "").slice(0, 300), me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("پرداخت ثبت شد.");
}

// ---- Schedules (stylist for self, admin for anyone) ----

const RANGES_PER_DAY = 2;

/** Reads w{day}_{i}_start/end and b{day}_{i}_start/end ("HH:MM"); empty pairs are skipped. */
function weekFromForm(fd: FormData) {
  const errors: Record<string, string> = {};
  const week = Array.from({ length: 7 }, (_, d) => {
    const read = (p: "w" | "b") =>
      Array.from({ length: RANGES_PER_DAY }, (_, i) => {
        const s = String(fd.get(`${p}${d}_${i}_start`) ?? "").trim();
        const e = String(fd.get(`${p}${d}_${i}_end`) ?? "").trim();
        if (!s && !e) return null;
        const startMin = hhmmToMinutes(toAsciiDigits(s));
        const endMin = hhmmToMinutes(toAsciiDigits(e));
        if (startMin === null || endMin === null) {
          errors[`day${d}`] = "ساعت را کامل و درست وارد کنید (مثل 09:00).";
          return null;
        }
        return { startMin, endMin };
      }).filter((r): r is { startMin: number; endMin: number } => r !== null);
    return { working: read("w"), breaks: read("b") };
  });
  return { week, errors };
}

async function scheduleOwner(fd: FormData) {
  const me = await who(["STYLIST", "SUPER_ADMIN"]);
  const stylistId = me.role === "STYLIST" ? me.id : String(fd.get("stylistId") ?? "");
  return { me, stylistId };
}

export async function saveScheduleAction(_p: FormState, fd: FormData): Promise<FormState> {
  const { me, stylistId } = await scheduleOwner(fd);
  const { week, errors } = weekFromForm(fd);
  if (Object.keys(errors).length) return { error: FIX_ERRORS, fieldErrors: errors };
  try {
    await svc.saveWeeklySchedule(stylistId, week, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("برنامه هفتگی ذخیره شد.");
}

export async function addTimeOffAction(_p: FormState, fd: FormData): Promise<FormState> {
  const { me, stylistId } = await scheduleOwner(fd);
  const read = (k: string) => toAsciiDigits(String(fd.get(k) ?? "")).trim();
  const [fromDate, toDate, fromTime, toTime] = [read("fromDate"), read("toDate"), read("fromTime") || "00:00", read("toTime") || "24:00"];
  const fm = hhmmToMinutes(fromTime);
  const tm = hhmmToMinutes(toTime);
  if (!isDateString(fromDate) || !isDateString(toDate) || fm === null || tm === null) return { error: "تاریخ و ساعت را درست وارد کنید." };
  try {
    await svc.addTimeOff(stylistId, { startsAt: fromTehran(fromDate, fm), endsAt: fromTehran(toDate, tm), reason: String(fd.get("reason") ?? "").trim().slice(0, 200) || null }, me, { confirmConflicts: fd.get("confirmConflicts") === "on" });
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("زمان عدم حضور ثبت شد.");
}

export async function removeTimeOffAction(fd: FormData): Promise<void> {
  const me = await who(["STYLIST", "SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (id.success) await svc.removeTimeOff(id.data, me).catch((e) => logger.warn("remove time off refused", { error: e instanceof Error ? e.message : e }));
  refresh();
}

const optDate = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().refine(isDateString, "تاریخ نامعتبر است.").nullable());
const recurringSchema = z.object({
  kind: z.enum(["DAILY", "WEEKLY", "MONTHLY_DAY", "MONTHLY_WEEKDAY"]),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
  monthDay: z.coerce.number().int().min(1).max(31).nullable(),
  monthWeek: z.coerce.number().int().refine((v) => v === -1 || (v >= 1 && v <= 4)).nullable(),
  monthWeekday: z.coerce.number().int().min(0).max(6).nullable(),
  startDate: optDate,
  endDate: optDate,
  note: z.string().max(200, "حداکثر ۲۰۰ نویسه").nullable(),
});

export async function addRecurringBlockAction(_p: FormState, fd: FormData): Promise<FormState> {
  const { me, stylistId } = await scheduleOwner(fd);
  const read = (k: string) => toAsciiDigits(String(fd.get(k) ?? "")).trim();
  const allDay = fd.get("allDay") === "on";
  const startMin = allDay ? 0 : hhmmToMinutes(read("fromTime") || "x");
  const endMin = allDay ? 1440 : hhmmToMinutes(read("toTime") || "x");
  if (startMin === null || endMin === null) return { error: FIX_ERRORS, fieldErrors: { time: "ساعت شروع و پایان را وارد کنید یا «تمام روز» را بزنید." } };
  const orNull = (k: string) => read(k) || null;
  const parsed = recurringSchema.safeParse({
    kind: read("kind"),
    weekdays: fd.getAll("weekdays").map(String),
    monthDay: orNull("monthDay"),
    monthWeek: orNull("monthWeek"),
    monthWeekday: orNull("monthWeekday"),
    startDate: read("startDate"),
    endDate: read("endDate"),
    note: String(fd.get("note") ?? "").trim() || null,
  });
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  const r = parsed.data;
  try {
    await svc.addRecurringBlock(
      stylistId,
      { ...r, startMin, endMin, weekdays: r.weekdays.reduce((m, d) => m | (1 << d), 0) },
      me,
      { confirmConflicts: fd.get("confirmConflicts") === "on" },
    );
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("زمان تکراری عدم حضور ثبت شد.");
}

export async function removeRecurringBlockAction(fd: FormData): Promise<void> {
  const me = await who(["STYLIST", "SUPER_ADMIN"]);
  const id = idSchema.safeParse(fd.get("id"));
  if (id.success) await svc.removeRecurringBlock(id.data, me).catch((e) => logger.warn("remove recurring block refused", { error: e instanceof Error ? e.message : e }));
  refresh();
}

// ---- Admin: booking settings ----

const settingsSchema = z.object({
  stylistApprovalRequired: z.boolean(),
  customerConfirmRequired: z.boolean(),
  autoCompleteAfterHours: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1, "حداقل ۱ ساعت").max(720, "حداکثر ۷۲۰ ساعت")]),
  slotStepMin: z.coerce.number().int().refine((v) => [5, 10, 15, 20, 30, 60].includes(v), "یکی از ۵، ۱۰، ۱۵، ۲۰، ۳۰ یا ۶۰ دقیقه"),
  horizonDays: z.coerce.number().int().min(1, "حداقل ۱ روز").max(365, "حداکثر ۳۶۵ روز"),
  minLeadMinutes: z.coerce.number().int().min(0, "۰ یا بیشتر").max(10080, "حداکثر ۷ روز"),
  customerChangeCutoffHours: z.coerce.number().int().min(0, "۰ یا بیشتر").max(720, "حداکثر ۷۲۰ ساعت"),
  priceDisplayUnit: z.enum(["RIAL", "TOMAN"]),
});

export async function saveBookingSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["SUPER_ADMIN"]);
  const s = (k: string) => toAsciiDigits(String(fd.get(k) ?? "")).trim();
  const parsed = settingsSchema.safeParse({
    stylistApprovalRequired: fd.get("stylistApprovalRequired") === "on",
    customerConfirmRequired: fd.get("customerConfirmRequired") === "on",
    autoCompleteAfterHours: s("autoCompleteAfterHours"),
    slotStepMin: s("slotStepMin"),
    horizonDays: s("horizonDays"),
    minLeadMinutes: s("minLeadMinutes"),
    customerChangeCutoffHours: s("customerChangeCutoffHours"),
    priceDisplayUnit: s("priceDisplayUnit"),
  });
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await svc.saveBookingSettings(parsed.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("تنظیمات رزرو ذخیره شد.");
}
