"use client";

import { useActionState } from "react";
import { createSalonStylistAction, updateStylistCommissionAction, type ActionResult } from "@/lib/salons/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type ServiceOption = { id: string; name: string };
type StylistRow = {
  id: string;
  name: string;
  phone: string;
  lineTitle: string | null;
  commissionPercent: number;
  bookingsCount: number;
  services: string[];
};

const initial: ActionResult = {};

function CommissionRowForm({ stylist }: { stylist: StylistRow }) {
  const [state, action, pending] = useActionState(updateStylistCommissionAction, initial);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-2/50 p-3">
      <input type="hidden" name="stylistId" value={stylist.id} />
      <div className="min-w-[10rem] flex-1">
        <p className="font-bold">{stylist.name}</p>
        <p className="font-mono text-xs text-muted" dir="ltr">
          {stylist.phone}
        </p>
        {stylist.services.length > 0 && (
          <p className="mt-1 text-xs text-muted">خدمات: {stylist.services.join("، ")}</p>
        )}
      </div>
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-muted">عنوان لاین</span>
        <input
          name="lineTitle"
          defaultValue={stylist.lineTitle ?? ""}
          required
          className="w-40 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-muted">سهم سالن (٪)</span>
        <input
          name="commissionPercent"
          type="number"
          min={0}
          max={100}
          defaultValue={stylist.commissionPercent}
          required
          className="w-24 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm"
        />
      </label>
      <div className="flex flex-col items-end gap-1 pt-4">
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره درصد"}
        </Button>
      </div>
      <div className="w-full text-xs text-muted">
        سهم آرایشگر: <strong>{(100 - stylist.commissionPercent).toLocaleString("fa-IR")}٪</strong> · تعداد نوبت‌ها:{" "}
        <strong>{stylist.bookingsCount.toLocaleString("fa-IR")}</strong>
        {state.message && <span className="ms-3 text-success">{state.message}</span>}
        {state.error && <span className="ms-3 text-danger">{state.error}</span>}
      </div>
    </form>
  );
}

export function SalonStylistsManager({
  stylists,
  services,
  defaultCommission,
}: {
  stylists: StylistRow[];
  services: ServiceOption[];
  defaultCommission: number;
}) {
  const [state, action, pending] = useActionState(createSalonStylistAction, initial);

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-bold">افزودن آرایشگر / لاین زیرمجموعه جدید</h2>
          <p className="text-xs text-muted">
            برای هر فردی که در سالن شما کار می‌کند یا لاین اجاره کرده (مثلاً لاین ناخن، کوتاهی، گریم...) یک پنل اختصاصی بسازید و درصد سهم سالن را مشخص کنید.
          </p>
        </div>

        <form action={action} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium">نام و نام خانوادگی آرایشگر</span>
            <input name="name" required placeholder="مثلاً مهدی کریمی" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">شماره موبایل (برای ورود به پنل)</span>
            <input name="phone" required dir="ltr" placeholder="09151234567" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">عنوان لاین / تخصص</span>
            <input name="lineTitle" required placeholder="مثلاً لاین کوتاهی و فید / لاین ناخن" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium">درصد سهم سالن از درآمد این فرد (٪)</span>
            <input
              name="commissionPercent"
              type="number"
              min={0}
              max={100}
              defaultValue={defaultCommission}
              required
              className="w-full rounded-xl border border-border bg-bg px-3 py-2"
            />
          </label>

          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium">توضیح کوتاه (نمایش در صفحه عمومی سالن)</span>
            <input name="bio" placeholder="مثلاً ۵ سال سابقه تخصصی در کوتاهی ژورنالی و گریم" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
          </label>

          {services.length > 0 && (
            <div className="space-y-2 sm:col-span-2">
              <span className="text-sm font-medium">خدماتی که این آرایشگر ارائه می‌دهد:</span>
              <div className="flex flex-wrap gap-2">
                {services.map((s) => (
                  <label key={s.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs">
                    <input type="checkbox" name="serviceIds" value={s.id} defaultChecked className="accent-accent" />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ایجاد حساب..." : "ایجاد پنل آرایشگر زیرمجموعه"}
            </Button>
          </div>
        </form>

        {state.error && (
          <p className="rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">{state.error}</p>
        )}
        {state.ok && (
          <div className="space-y-2 rounded-xl border border-success/30 bg-success-bg px-4 py-3 text-sm text-success">
            <p className="font-medium">{state.message}</p>
            {state.tempPassword && (
              <p className="font-mono text-base font-bold" dir="ltr">
                رمز عبور موقت: {state.tempPassword}
              </p>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-bold">لیست آرایشگران و تنظیم درصدها ({stylists.length.toLocaleString("fa-IR")} نفر)</h2>
        {stylists.length === 0 ? (
          <p className="text-sm text-muted">هنوز آرایشگر زیرمجموعه‌ای تعریف نکرده‌اید.</p>
        ) : (
          <div className="space-y-3">
            {stylists.map((s) => (
              <CommissionRowForm key={s.id} stylist={s} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
