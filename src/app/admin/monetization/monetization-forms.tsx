"use client";

import { useActionState } from "react";
import {
  saveMonetizationSettingsAction,
  upsertSubscriptionPlanAction,
  type ActionResult,
} from "@/lib/salons/actions";
import { Button } from "@/components/ui/button";

const initial: ActionResult = {};

export function MonetizationSettingsForm({
  settings,
}: {
  settings: {
    enableSubscriptions: boolean;
    enablePlatformCommission: boolean;
    platformCommissionPercent: number;
    salonCommissionPercent: number | null;
  };
}) {
  const [state, action, pending] = useActionState(saveMonetizationSettingsAction, initial);

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-bg p-4">
          <input
            type="checkbox"
            name="enableSubscriptions"
            defaultChecked={settings.enableSubscriptions}
            className="mt-1 h-4 w-4 accent-accent"
          />
          <div>
            <p className="font-bold">فعال‌سازی فروش پلن اشتراک (هفتگی، ماهانه، سالانه)</p>
            <p className="mt-1 text-xs text-muted">
              با فعال بودن این گزینه، سالن‌ها می‌توانند در پنل خود پلن اشتراک خریداری کنند. با غیرفعال کردن آن، عضویت بدون نیاز به پلن خواهد بود.
            </p>
          </div>
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-bg p-4">
          <input
            type="checkbox"
            name="enablePlatformCommission"
            defaultChecked={settings.enablePlatformCommission}
            className="mt-1 h-4 w-4 accent-accent"
          />
          <div>
            <p className="font-bold">فعال‌سازی دریافت درصد پلتفرم از درآمد سالن‌ها</p>
            <p className="mt-1 text-xs text-muted">
              با فعال بودن این گزینه، درصدی از درآمد نوبت‌های تکمیل‌شده سالن‌ها به‌عنوان کارمزد پلتفرم محاسبه می‌شود.
            </p>
          </div>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium">درصد پیش‌فرض پلتفرم از درآمد سالن‌ها (٪)</span>
          <input
            name="platformCommissionPercent"
            type="number"
            min={0}
            max={100}
            required
            defaultValue={settings.platformCommissionPercent}
            className="w-full rounded-xl border border-border bg-bg px-3 py-2"
          />
          <span className="block text-xs text-muted">قابل بازنویسی برای هر سالن در بخش «مدیریت سالن‌ها»</span>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium">درصد پیش‌فرض سالن از آرایشگر مستقل (٪ — اختیاری)</span>
          <input
            name="salonCommissionPercent"
            type="number"
            min={0}
            max={100}
            defaultValue={settings.salonCommissionPercent ?? ""}
            placeholder="مثلاً 30"
            className="w-full rounded-xl border border-border bg-bg px-3 py-2"
          />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره تنظیمات درآمدزایی"}
        </Button>
        {state.message && <span className="text-sm text-success">{state.message}</span>}
        {state.error && <span className="text-sm text-danger">{state.error}</span>}
      </div>
    </form>
  );
}

export function SubscriptionPlanForm({
  plan,
}: {
  plan?: {
    id: string;
    name: string;
    interval: "WEEKLY" | "MONTHLY" | "YEARLY";
    priceRials: bigint;
    maxStylists: number | null;
    description: string | null;
    features: unknown;
    isActive: boolean;
    isFeatured: boolean;
  };
}) {
  const [state, action, pending] = useActionState(upsertSubscriptionPlanAction, initial);
  const featuresText = Array.isArray(plan?.features) ? (plan.features as string[]).join("\n") : "";

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {plan && <input type="hidden" name="id" value={plan.id} />}

      <label className="space-y-1 text-xs">
        <span className="font-medium">نام پلن</span>
        <input
          name="name"
          required
          defaultValue={plan?.name ?? ""}
          placeholder="مثلاً پلن ماهانه حرفه‌ای"
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
        />
      </label>

      <label className="space-y-1 text-xs">
        <span className="font-medium">دوره زمانی</span>
        <select name="interval" defaultValue={plan?.interval ?? "MONTHLY"} className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm">
          <option value="WEEKLY">هفتگی (۷ روز)</option>
          <option value="MONTHLY">ماهانه (۳۰ روز)</option>
          <option value="YEARLY">سالانه (۳۶۵ روز)</option>
        </select>
      </label>

      <label className="space-y-1 text-xs">
        <span className="font-medium">قیمت (تومان)</span>
        <input
          name="priceToman"
          type="number"
          min={0}
          step={1000}
          required
          defaultValue={plan ? Number(plan.priceRials / 10n) : 490000}
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
        />
      </label>

      <label className="space-y-1 text-xs">
        <span className="font-medium">سقف آرایشگر زیرمجموعه (خالی = نامحدود)</span>
        <input
          name="maxStylists"
          type="number"
          min={1}
          max={500}
          defaultValue={plan?.maxStylists ?? ""}
          placeholder="نامحدود"
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
        />
      </label>

      <label className="space-y-1 text-xs sm:col-span-2">
        <span className="font-medium">توضیح کوتاه</span>
        <input
          name="description"
          defaultValue={plan?.description ?? ""}
          placeholder="مناسب سالن‌های فعال در مشهد..."
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
        />
      </label>

      <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-3">
        <span className="font-medium">امکانات پلن (هر خط یک مورد)</span>
        <textarea
          name="featuresText"
          rows={3}
          defaultValue={featuresText}
          placeholder={"صفحه اختصاصی سالن در مشهد\nنوبت‌دهی آنلاین ۲۴ ساعته\nتعریف آرایشگران زیرمجموعه و درصدها"}
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
        />
      </label>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" name="isActive" defaultChecked={plan ? plan.isActive : true} className="accent-accent" />
          فعال
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" name="isFeatured" defaultChecked={plan ? plan.isFeatured : false} className="accent-accent" />
          پیشنهاد ویژه
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "در حال ذخیره..." : plan ? "بروزرسانی پلن" : "ایجاد پلن جدید"}
        </Button>
        {state.message && <span className="text-xs text-success">{state.message}</span>}
        {state.error && <span className="text-xs text-danger">{state.error}</span>}
      </div>
    </form>
  );
}
