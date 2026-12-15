"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole, assertUser } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { UploadError } from "@/lib/uploads/validate";
import { fileFromForm } from "@/lib/cms/content-schema";
import { markAllRead, markRead } from "@/lib/notifications/service";
import { TICKET_PRIORITIES, TICKET_STATUSES } from "./access";
import * as svc from "./service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const TOO_MANY = "تعداد درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید.";
const idSchema = z.string().min(1).max(40);
const optId = z
  .string()
  .max(40)
  .optional()
  .transform((v) => v || null);

async function me(roles?: readonly ("SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER")[]) {
  const u = roles ? await assertRole(roles) : await assertUser();
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip };
}
function failure(e: unknown, fileField = "attachment"): FormState {
  if (e instanceof UploadError) return { error: "پیوست قابل قبول نیست.", fieldErrors: { [fileField]: e.message } };
  if (e instanceof svc.TicketError) return { error: e.message };
  logger.error("ticket action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => revalidatePath("/", "layout");

const createSchema = z.object({
  subject: z.string().trim().min(5, "موضوع حداقل ۵ کاراکتر است.").max(150, "موضوع طولانی است."),
  description: z.string().trim().min(10, "توضیح حداقل ۱۰ کاراکتر است.").max(5000, "توضیح حداکثر ۵۰۰۰ کاراکتر است."),
  categoryId: optId,
  related: z
    .string()
    .max(60)
    .optional()
    .transform((v) => v || ""),
});

/** Customer creates a ticket; related = "booking:<id>" | "order:<id>" | "product:<id>" | "". Ownership checked in the service. */
export async function createTicketAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await me(["CUSTOMER"]);
  if (!(await rateLimit(`ticket:create:${user.id}`, 5, 60 * 60 * 1000)).ok) return { error: TOO_MANY };
  const parsed = createSchema.safeParse({ subject: fd.get("subject"), description: fd.get("description"), categoryId: fd.get("categoryId") ?? undefined, related: fd.get("related") ?? undefined });
  if (!parsed.success) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: fieldErrors(parsed.error.issues) };
  const m = /^(booking|order|product):([a-z0-9]{1,40})$/.exec(parsed.data.related);
  if (parsed.data.related && !m) return { error: "مورد مرتبط نامعتبر است." };
  let id: string;
  try {
    id = (
      await svc.createTicket(
        {
          subject: parsed.data.subject,
          description: parsed.data.description.replace(/\r\n/g, "\n"),
          categoryId: parsed.data.categoryId,
          bookingId: m?.[1] === "booking" ? m[2] : null,
          orderId: m?.[1] === "order" ? m[2] : null,
          productId: m?.[1] === "product" ? m[2] : null,
        },
        user,
        fileFromForm(fd, "attachment"),
      )
    ).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/account/tickets/${id}`);
}

export async function replyTicketAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  if (!(await rateLimit(`ticket:reply:${user.id}`, 30, 60 * 60 * 1000)).ok) return { error: TOO_MANY };
  const id = idSchema.safeParse(fd.get("id"));
  const body = z.string().trim().min(2, "پیام را بنویسید.").max(5000, "پیام طولانی است.").safeParse(fd.get("body") ?? "");
  if (!id.success) return { error: FAILED };
  if (!body.success) return { error: body.error.issues[0].message, fieldErrors: { body: body.error.issues[0].message } };
  try {
    await svc.replyToTicket(id.data, body.data.replace(/\r\n/g, "\n"), user, { internal: fd.get("internal") === "on", attachment: fileFromForm(fd, "attachment") });
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok(fd.get("internal") === "on" ? "یادداشت داخلی ثبت شد." : "پیام ارسال شد.");
}

export async function ticketStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const parsed = z.object({ id: idSchema, to: z.enum(TICKET_STATUSES) }).safeParse({ id: fd.get("id"), to: fd.get("to") });
  if (!parsed.success) return { error: FAILED };
  try {
    const changed = await svc.changeTicketStatus(parsed.data.id, parsed.data.to, user);
    refresh();
    return ok(changed ? "وضعیت تیکت به‌روز شد." : "این تغییر قبلاً ثبت شده بود.");
  } catch (e) {
    return failure(e);
  }
}

export async function ticketAdminAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await me(["SUPER_ADMIN"]);
  const parsed = z
    .object({ id: idSchema, assignee: z.string().max(40), priority: z.enum(TICKET_PRIORITIES), categoryId: z.string().max(40) })
    .safeParse({ id: fd.get("id"), assignee: fd.get("assignee") ?? "", priority: fd.get("priority"), categoryId: fd.get("categoryId") ?? "" });
  if (!parsed.success) return { error: FAILED };
  try {
    await svc.assignTicket(parsed.data.id, parsed.data.assignee || null, user);
    await svc.setTicketMeta(parsed.data.id, { priority: parsed.data.priority, categoryId: parsed.data.categoryId || null }, user);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("ذخیره شد.");
}

export async function saveTicketCategoryAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await me(["SUPER_ADMIN"]);
  const parsed = z
    .object({ id: optId, name: z.string().trim().min(2, "نام را وارد کنید.").max(100), description: z.string().trim().max(300).transform((v) => v || null), isActive: z.boolean() })
    .safeParse({ id: fd.get("id") ?? undefined, name: fd.get("name"), description: fd.get("description") ?? "", isActive: fd.get("isActive") === "on" });
  if (!parsed.success) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await svc.saveTicketCategory({ ...parsed.data, id: parsed.data.id ?? undefined }, user);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("دسته ذخیره شد.");
}

// ---- Notifications (any signed-in user, own notifications only) ----

export async function openNotificationAction(fd: FormData): Promise<void> {
  const user = await assertUser();
  const id = idSchema.safeParse(fd.get("id"));
  const r = id.success ? await markRead(user.id, id.data) : null;
  refresh();
  redirect(r?.link ?? "/notifications");
}

export async function markAllReadAction(): Promise<void> {
  const user = await assertUser();
  await markAllRead(user.id);
  refresh();
}
