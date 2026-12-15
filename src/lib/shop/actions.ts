"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole, assertUser } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeIranMobile, toAsciiDigits } from "@/lib/validation";
import { ORDER_STATUSES } from "./order-state";
import * as svc from "./service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);

async function who(roles?: readonly ("SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER")[]) {
  const u = roles ? await assertRole(roles) : await assertUser();
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip, phone: u.phone };
}
function failure(e: unknown): FormState {
  if (e instanceof svc.ShopError) return { error: e.message };
  logger.error("shop action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(CATALOG_TAG); // cached public reads (src/lib/public-cache.ts)
};
const qty = (v: FormDataEntryValue | null) => Number(toAsciiDigits(String(v ?? "")).trim());

export async function addToCartAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  const id = idSchema.safeParse(fd.get("productId"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.updateCart(id.data, qty(fd.get("quantity")) || 1, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("به سبد خرید اضافه شد.");
}

export async function updateCartAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  const id = idSchema.safeParse(fd.get("productId"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.updateCart(id.data, qty(fd.get("quantity")), me, { set: true });
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("سبد به‌روز شد.");
}

const checkoutSchema = z
  .object({
    fulfillment: z.enum(["PICKUP", "DELIVERY"], "روش تحویل را انتخاب کنید."),
    contactPhone: z.string().transform((v, ctx) => {
      const n = normalizeIranMobile(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "شماره موبایل معتبر نیست." });
        return z.NEVER;
      }
      return n;
    }),
    address: z.string().trim().max(500, "آدرس طولانی است.").transform((v) => v || null),
    customerNote: z.string().trim().max(1000, "یادداشت طولانی است.").transform((v) => v || null),
  })
  .refine((v) => v.fulfillment === "PICKUP" || (v.address && v.address.length >= 10), { message: "آدرس کامل را وارد کنید.", path: ["address"] });

export async function checkoutAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who(["CUSTOMER"]);
  if (!(await rateLimit(`checkout:user:${me.id}`, 10, 60 * 60 * 1000)).ok) return { error: "تعداد درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید." };
  const parsed = checkoutSchema.safeParse({
    fulfillment: fd.get("fulfillment"),
    contactPhone: String(fd.get("contactPhone") ?? ""),
    address: String(fd.get("address") ?? ""),
    customerNote: String(fd.get("customerNote") ?? ""),
  });
  if (!parsed.success) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: fieldErrors(parsed.error.issues) };
  let id: string;
  try {
    id = (await svc.checkout(parsed.data, me)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/account/orders/${id}`);
}

export async function changeOrderStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await who();
  const parsed = z
    .object({ id: idSchema, to: z.enum(ORDER_STATUSES), reason: z.string().trim().max(500).optional() })
    .safeParse({ id: fd.get("id"), to: fd.get("to"), reason: (fd.get("reason") as string) ?? undefined });
  if (!parsed.success) return { error: FAILED };
  try {
    const r = await svc.changeOrderStatus(parsed.data.id, parsed.data.to, me, parsed.data.reason ?? null);
    refresh();
    return ok(r.changed ? "وضعیت سفارش به‌روز شد." : "این تغییر قبلاً ثبت شده بود.");
  } catch (e) {
    return failure(e);
  }
}
