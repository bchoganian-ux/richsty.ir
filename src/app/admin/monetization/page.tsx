import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getAdminMonetizationData } from "@/lib/salons/queries";
import { toggleSubscriptionPlanAction } from "@/lib/salons/actions";
import { PLAN_INTERVAL_LABELS, SALON_GENDER_SHORT } from "@/lib/salons/schema";
import { formatMoney } from "@/lib/money";
import { formatTehranDay, tehranDate } from "@/lib/booking/time";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonetizationSettingsForm, SubscriptionPlanForm } from "./monetization-forms";

export const metadata: Metadata = { title: "تنظیمات درآمدزایی و پلن‌های اشتراک", robots: { index: false } };

export default async function AdminMonetizationPage() {
  await requireRolePage(["SUPER_ADMIN"], "/admin/monetization");
  const { settings, plans, recentSubscriptions } = await getAdminMonetizationData();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black">مدیریت درآمدزایی، پلن‌های اشتراک و درصد پلتفرم</h1>
        <p className="mt-1 text-sm text-muted">
          در این بخش می‌توانید مدل درآمدی سایت (فروش پلن هفتگی/ماهانه/سالانه یا دریافت درصد از درآمد سالن‌ها یا هر دو هم‌زمان) را فعال، غیرفعال و ویرایش کنید.
        </p>
      </div>

      {/* Global Toggles */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">تنظیمات کلان مدل درآمدی</h2>
        <MonetizationSettingsForm settings={settings} />
      </Card>

      {/* Existing Plans */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold">پلن‌های اشتراک تعریف‌شده ({plans.length.toLocaleString("fa-IR")})</h2>
        {plans.map((p) => (
          <Card key={p.id} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{p.name}</span>
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                  {PLAN_INTERVAL_LABELS[p.interval]}
                </span>
                <span className="text-xs font-medium text-accent-text">{formatMoney(p.priceRials, "TOMAN")}</span>
                <span className="text-xs text-muted">({p._count.subscriptions.toLocaleString("fa-IR")} اشتراک ثبت‌شده)</span>
              </div>
              <form action={toggleSubscriptionPlanAction}>
                <input type="hidden" name="planId" value={p.id} />
                <Button type="submit" size="sm" variant="secondary">
                  {p.isActive ? "غیرفعال کردن" : "فعال کردن"}
                </Button>
              </form>
            </div>
            <SubscriptionPlanForm plan={p} />
          </Card>
        ))}

        <Card className="space-y-4">
          <h3 className="font-bold">افزودن پلن اشتراک جدید</h3>
          <SubscriptionPlanForm />
        </Card>
      </div>

      {/* Recent Subscriptions */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">آخرین اشتراک‌های فعال‌شده توسط سالن‌ها</h2>
        {recentSubscriptions.length === 0 ? (
          <p className="text-sm text-muted">هنوز اشتراکی توسط سالن‌ها خریداری نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="py-2">سالن</th>
                  <th className="py-2">نوع</th>
                  <th className="py-2">پلن</th>
                  <th className="py-2">مبلغ</th>
                  <th className="py-2">اعتبار تا</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentSubscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 font-medium">{sub.salon.name}</td>
                    <td className="py-2.5 text-xs text-muted">{SALON_GENDER_SHORT[sub.salon.gender]}</td>
                    <td className="py-2.5">
                      {sub.plan.name} ({PLAN_INTERVAL_LABELS[sub.plan.interval]})
                    </td>
                    <td className="py-2.5">{formatMoney(sub.priceRials, "TOMAN")}</td>
                    <td className="py-2.5 text-xs text-muted">{formatTehranDay(tehranDate(sub.endsAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
