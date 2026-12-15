"use client";

import { useActionState } from "react";
import { updateSalonProfileAction, type ActionResult } from "@/lib/salons/actions";
import { MASHHAD_NEIGHBORHOODS } from "@/lib/salons/schema";
import { Button } from "@/components/ui/button";

const initial: ActionResult = {};

export function SalonSettingsForm({
  salon,
}: {
  salon: {
    name: string;
    gender: "MEN" | "WOMEN";
    neighborhood: string | null;
    address: string | null;
    phone: string | null;
    description: string | null;
    defaultStylistCommissionPercent: number;
  };
}) {
  const [state, action, pending] = useActionState(updateSalonProfileAction, initial);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1 text-sm">
        <span className="font-medium">نام سالن / آرایشگاه</span>
        <input name="name" required defaultValue={salon.name} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">نوع آرایشگاه</span>
        <select name="gender" defaultValue={salon.gender} className="w-full rounded-xl border border-border bg-bg px-3 py-2">
          <option value="MEN">آرایشگاه مردانه</option>
          <option value="WOMEN">آرایشگاه زنانه</option>
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">محله در مشهد</span>
        <select name="neighborhood" defaultValue={salon.neighborhood ?? MASHHAD_NEIGHBORHOODS[0]} className="w-full rounded-xl border border-border bg-bg px-3 py-2">
          {MASHHAD_NEIGHBORHOODS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">شماره تماس سالن</span>
        <input name="phone" dir="ltr" defaultValue={salon.phone ?? ""} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">آدرس دقیق (مشهد)</span>
        <input name="address" defaultValue={salon.address ?? ""} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">درصد پیش‌فرض سهم سالن از آرایشگران زیرمجموعه (٪)</span>
        <input
          name="defaultStylistCommissionPercent"
          type="number"
          min={0}
          max={100}
          required
          defaultValue={salon.defaultStylistCommissionPercent}
          className="w-full rounded-xl border border-border bg-bg px-3 py-2"
        />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">معرفی و توضیحات سالن</span>
        <textarea name="description" rows={4} defaultValue={salon.description ?? ""} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ذخیره..." : "ذخیره تنظیمات سالن"}
        </Button>
      </div>

      {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
      {state.message && <p className="text-sm text-success sm:col-span-2">{state.message}</p>}
    </form>
  );
}
