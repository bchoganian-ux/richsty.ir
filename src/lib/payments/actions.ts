"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import type { FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { getGateway } from "./gateway";
import { fakeMarkPaid } from "./providers/fake";
import { PaymentError, startPayment } from "./service";

/** Customer starts an online payment for their own order/booking; amount comes from the DB. */
export async function startPaymentAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await assertRole(["CUSTOMER"]);
  const { ip } = await getRequestMeta();
  const parsed = z.object({ purpose: z.enum(["ORDER", "BOOKING"]), id: z.string().min(1).max(40) }).safeParse({ purpose: fd.get("purpose"), id: fd.get("id") });
  if (!parsed.success) return { error: "درخواست نامعتبر است." };
  if (!(await rateLimit(`payment:user:${user.id}`, 10, 15 * 60 * 1000)).ok) return { error: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید." };
  let url: string;
  try {
    url = (await startPayment(parsed.data, { id: user.id, role: user.role, ip })).redirectUrl;
  } catch (e) {
    if (e instanceof PaymentError) return { error: e.message };
    logger.error("start payment failed", { error: e });
    return { error: "اتصال به درگاه انجام نشد. دوباره تلاش کنید." };
  }
  redirect(url);
}

/** FAKE gateway page buttons (tests/dev only). Paying marks the provider-side record; the callback still verifies. */
export async function fakeGatewayAction(fd: FormData): Promise<void> {
  if (getGateway()?.name !== "fake") redirect("/");
  const authority = String(fd.get("authority") ?? "").slice(0, 128);
  const pay = fd.get("outcome") === "pay";
  if (pay) await fakeMarkPaid(authority);
  redirect(`/payments/callback?authority=${encodeURIComponent(authority)}&status=${pay ? "OK" : "NOK"}`);
}
