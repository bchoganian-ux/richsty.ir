"use client";

import { useActionState } from "react";
import { createSalonServiceAction, type ActionResult } from "@/lib/salons/actions";
import { Button } from "@/components/ui/button";

const initial: ActionResult = {};

export function SalonServiceForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createSalonServiceAction, initial);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1 text-sm">
        <span className="font-medium">نام خدمت</span>
        <input name="name" required placeholder="مثلاً کوتاهی فید تخصصی / کاشت ناخن ژل" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">دسته‌بندی</span>
        <select name="categoryId" className="w-full rounded-xl border border-border bg-bg px-3 py-2">
          <option value="">بدون دسته</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">قیمت (تومان)</span>
        <input name="priceToman" type="number" min={1000} step={1000} required placeholder="مثلاً 350000" className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm">
        <span className="font-medium">مدت زمان (دقیقه)</span>
        <input name="durationMin" type="number" min={10} max={480} step={5} required defaultValue={45} className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium">توضیحات خدمت</span>
        <textarea name="description" rows={2} placeholder="توضیح مختصر درباره نحوه اجرا و مواد مصرفی..." className="w-full rounded-xl border border-border bg-bg px-3 py-2" />
      </label>

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "در حال ثبت..." : "افزودن خدمت به سالن"}
        </Button>
      </div>

      {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
      {state.message && <p className="text-sm text-success sm:col-span-2">{state.message}</p>}
    </form>
  );
}
