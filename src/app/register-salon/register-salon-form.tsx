"use client";

import { useActionState } from "react";
import { registerSalonAction, type ActionResult } from "@/lib/salons/actions";
import { MASHHAD_NEIGHBORHOODS } from "@/lib/salons/schema";
import { Button } from "@/components/ui/button";

const initial: ActionResult = {};

export function RegisterSalonForm() {
  const [state, action, pending] = useActionState(registerSalonAction, initial);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h2 className="text-lg font-bold">۱. اطلاعات مدیر سالن (حساب اصلی)</h2>
        <p className="text-xs text-muted">این حساب مالک سالن است و می‌تواند آرایشگران زیرمجموعه و درصدها را تعریف کند.</p>
      </div>

      <label className="space-y-1 text-sm">
        <span className="font-medium">نام و نام خانوادگی مدیر سالن</span>
        <input name="ownerName" required placeholder="مثلاً باربد رضایی" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">شماره موبایل (نام کاربری)</span>
        <input name="ownerPhone" required dir="ltr" placeholder="09151112233" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">رمز عبور (حداقل ۸ کاراکتر)</span>
        <input name="password" type="password" required minLength={8} dir="ltr" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <div className="border-t border-border pt-4 sm:col-span-2">
        <h2 className="text-lg font-bold">۲. اطلاعات آرایشگاه / سالن در مشهد</h2>
      </div>

      <label className="space-y-1 text-sm">
        <span className="font-medium">نام آرایشگاه / سالن زیبایی</span>
        <input name="salonName" required placeholder="مثلاً آرایشگاه مردانه باربد" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">دسته‌بندی آرایشگاه</span>
        <select name="gender" required className="w-full rounded-xl border border-border bg-bg px-3 py-2">
          <option value="WOMEN">آرایشگاه زنانه</option>
          <option value="MEN">آرایشگاه مردانه</option>
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">محله در مشهد</span>
        <select name="neighborhood" required className="w-full rounded-xl border border-border bg-bg px-3 py-2">
          {MASHHAD_NEIGHBORHOODS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">تلفن تماس سالن (اختیاری)</span>
        <input name="salonPhone" dir="ltr" placeholder="05137654321" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">آدرس دقیق سالن در مشهد</span>
        <input name="address" required placeholder="مشهد، بلوار سجاد، نبش حامد جنوبی، پلاک ۲۴" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">معرفی کوتاه سالن (اختیاری)</span>
        <textarea name="description" rows={3} placeholder="درباره خدمات تخصصی، لاین‌ها و فضای سالن خود بنویسید..." className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      {state.error && (
        <p className="rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger sm:col-span-2">{state.error}</p>
      )}

      <div className="sm:col-span-2">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "در حال ثبت سالن و ورود به پنل..." : "ثبت رایگان سالن و ورود به پنل مدیریت"}
        </Button>
      </div>
    </form>
  );
}
