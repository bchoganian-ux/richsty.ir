import type { Metadata } from "next";
import { CheckCircle2, Sparkles } from "lucide-react";
import { getActiveSubscriptionPlans, getMonetizationSettings } from "@/lib/salons/queries";
import { PLAN_INTERVAL_LABELS } from "@/lib/salons/schema";
import { formatMoney } from "@/lib/money";
import { PageShell } from "@/components/content/page-shell";
import { Card } from "@/components/ui/card";
import { RegisterSalonForm } from "./register-salon-form";

export const metadata: Metadata = {
  title: "ثبت آرایشگاه و سالن زیبایی در مشهد",
  description: "عضویت آرایشگاه‌های زنانه و مردانه مشهد با پنل اختصاصی مدیریت لاین‌ها، درصد آرایشگران و نوبت‌دهی آنلاین",
};

export default async function RegisterSalonPage() {
  const [monetization, plans] = await Promise.all([getMonetizationSettings(), getActiveSubscriptionPlans()]);

  return (
    <PageShell
      title="ثبت سالن و آرایشگاه شما در مشهد"
      lead="پنل اختصاصی مدیریت سالن، تعریف آرایشگران و لاین‌های زیرمجموعه، تعیین درصد همکاری و سیستم نوبت‌دهی آنلاین ۲۴ ساعته"
      wide
    >
      <div className="grid gap-8 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <RegisterSalonForm />
        </Card>

        <div className="space-y-5 lg:col-span-2">
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">امکانات پنل مدیر سالن</h2>
            <ul className="space-y-2 text-sm text-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                صفحه اختصاصی سالن در دسته‌بندی آرایشگاه‌های زنانه یا مردانه مشهد
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                تعریف نامحدود لاین و آرایشگر زیرمجموعه با پنل مجزا برای هر نفر
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                تعیین دقیق درصد سهم سالن و آرایشگر برای هر لاین به صورت جداگانه
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                رزرو آنلاین، مدیریت زمان‌های عدم حضور، نمونه‌کار قبل و بعد و کیف پول
              </li>
            </ul>
          </Card>

          {monetization.enableSubscriptions && plans.length > 0 && (
            <Card className="space-y-3">
              <div className="flex items-center gap-2 font-bold">
                <Sparkles className="h-4 w-4 text-accent-text" />
                پلن‌های عضویت سالن‌ها
              </div>
              <div className="space-y-2.5">
                {plans.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl border border-border bg-bg p-3 text-sm">
                    <div>
                      <p className="font-bold">{p.name}</p>
                      <p className="text-xs text-muted">{PLAN_INTERVAL_LABELS[p.interval]}</p>
                    </div>
                    <span className="font-black text-accent-text">{formatMoney(p.priceRials, "TOMAN")}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </PageShell>
  );
}
