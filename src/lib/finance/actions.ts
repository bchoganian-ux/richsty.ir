"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CATALOG_TAG, PORTFOLIO_TAG } from "@/lib/public-cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { parseRials } from "@/lib/money";
import { toAsciiDigits } from "@/lib/validation";
import * as fin from "./settlements";

// All finance actions are SUPER_ADMIN only (role checked before anything else).

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);

async function admin() {
  const u = await assertRole(["SUPER_ADMIN"]);
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip };
}
function failure(e: unknown): FormState {
  if (e instanceof fin.FinanceError) return { error: e.message };
  logger.error("finance action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(CATALOG_TAG); updateTag(PORTFOLIO_TAG); // cached public reads (src/lib/public-cache.ts)
};
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").slice(0, max);

export async function startBookingRefundAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await fin.startBookingRefund(id.data, str(fd, "reason"), me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("بازپرداخت شروع شد.");
}

export async function completeRefundAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const parsed = z.object({ kind: z.enum(["order", "booking"]), id: idSchema, destination: z.enum(["WALLET", "EXTERNAL"]) }).safeParse({ kind: fd.get("kind"), id: fd.get("id"), destination: fd.get("destination") });
  if (!parsed.success) return { error: "روش بازپرداخت را انتخاب کنید." };
  const note = str(fd, "note");
  if (parsed.data.destination === "EXTERNAL" && note.trim().length < 3) return { error: "برای بازپرداخت خارج از سیستم، شماره پیگیری یا توضیح لازم است.", fieldErrors: { note: "توضیح لازم است." } };
  try {
    const done = await fin.completeRefund({ kind: parsed.data.kind, id: parsed.data.id }, parsed.data.destination, note, me);
    refresh();
    return ok(done ? "بازپرداخت ثبت شد." : "این بازپرداخت قبلاً ثبت شده بود.");
  } catch (e) {
    return failure(e);
  }
}

export async function settleBookingAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    const s = await fin.settleBooking(id.data, me.id);
    refresh();
    return s ? ok("تسویه آرایشگر ثبت شد.") : { error: "تسویه انجام نشد: نوبت باید انجام‌شده و پرداخت‌شده باشد و درصد کمیسیون در تنظیمات مالی تعیین شده باشد." };
  } catch (e) {
    return failure(e);
  }
}

export async function markSettlementPaidAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await fin.markSettlementPaid(id.data, str(fd, "reference", 100), me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("پرداخت به آرایشگر ثبت شد.");
}

export async function adjustWalletAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const raw = toAsciiDigits(str(fd, "amount", 20)).replace(/[\s,٬]/g, "");
  const negative = raw.startsWith("-");
  const abs = parseRials(negative ? raw.slice(1) : raw);
  const parsed = z
    .object({ ownerId: idSchema, walletType: z.enum(["CUSTOMER", "STYLIST"]), reason: z.string().trim().min(5, "دلیل را کامل بنویسید (حداقل ۵ کاراکتر).").max(300), requestKey: z.string().min(8).max(64) })
    .safeParse({ ownerId: fd.get("ownerId"), walletType: fd.get("walletType"), reason: str(fd, "reason", 300), requestKey: fd.get("requestKey") });
  const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error.issues);
  if (abs === null || abs === 0n) errs.amount = "مبلغ صحیح غیرصفر به ریال (برای کسر، با منفی).";
  if (!parsed.success || abs === null || abs === 0n) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: errs };
  try {
    const r = await fin.adjustWallet({ ...parsed.data, amount: negative ? -abs : abs }, me);
    refresh();
    return ok(r.created ? "اصلاحیه ثبت شد." : "این اصلاحیه قبلاً ثبت شده بود.");
  } catch (e) {
    return failure(e);
  }
}

export async function reverseTransactionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    const r = await fin.reverseTransaction(id.data, str(fd, "reason", 300), me);
    refresh();
    return ok(r.created ? "تراکنش برگشت داده شد." : "این تراکنش قبلاً برگشت داده شده بود.");
  } catch (e) {
    return failure(e);
  }
}

export async function saveFinanceSettingsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const pct = toAsciiDigits(str(fd, "salonCommissionPercent", 5)).trim();
  if (pct && !/^\d{1,3}$/.test(pct)) return { error: "درصد را عدد صحیح وارد کنید.", fieldErrors: { salonCommissionPercent: "عدد صحیح ۰ تا ۱۰۰ (خالی = تسویه خاموش)" } };
  try {
    await fin.saveFinanceSettings({ salonCommissionPercent: pct ? Number(pct) : null, refundPolicyText: str(fd, "refundPolicyText", 5000).trim() || null, allowStylistWithdrawal: fd.get("allowStylistWithdrawal") === "on" }, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("تنظیمات مالی ذخیره شد.");
}

export async function setStylistCommissionAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("stylistId"));
  const pct = toAsciiDigits(str(fd, "percent", 5)).trim();
  if (!id.success || (pct && !/^\d{1,3}$/.test(pct))) return { error: "درصد را عدد صحیح وارد کنید (خالی = همان درصد کلی)." };
  try {
    await fin.setStylistCommission(id.data, pct ? Number(pct) : null, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("ذخیره شد.");
}
