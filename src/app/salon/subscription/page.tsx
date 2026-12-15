import type { Metadata } from "next";
import { CheckCircle2, CreditCard, Sparkles } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { PLAN_INTERVAL_LABELS } from "@/lib/salons/schema";
import { formatMoney } from "@/lib/money";
import { formatTehranDay, tehranDate } from "@/lib/booking/time";
import { Card } from "@/components/ui/card";
import { SubscribeButton } from "./subscribe-button";

export const metadata: Metadata = { title: "اشتراک و پلن‌های سالن", robots: { index: false } };

export default async function SalonSubscriptionPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon/subscription");
  const data = await getSalonOwnerDashboard(user.id);
  if (!data) return <Card>سالن پیدا نشد.</Card>;

  const { monetization, activePlans, activeSubscription, salon } = data;
  const effectivePlatformCommission = salon.platformCommissionPercent ?? monetization.platformCommissionPercent;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">اشتراک و تعرفه‌های پلتفرم</h1>
        <p className="mt-1 text-sm text-muted">مدیریت پلن عضویت سالن (هفتگی، ماهانه، سالانه) و مشاهده نرخ کمیسیون پلتفرم</p>
      </div>

      {/* Platform Commission Info */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-bold">مدل کمیسیون پلتفرم</h2>
          <p className="text-sm text-muted">
            {monetization.enablePlatformCommission
              ? `در حال حاضر ${effectivePlatformCommission.toLocaleString("fa-IR")}٪ از درآمد نوبت‌های آنلاین تکمیل‌شده به‌عنوان سهم پلتفرم محاسبه می‌شود.`
              : "دریافت درصد کمیسیون از درآمد سالن‌ها در حال حاضر توسط مدیریت سایت غیرفعال است."}
          </p>
        </div>
        <span className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium">
          {monetization.enablePlatformCommission ? `${effectivePlatformCommission.toLocaleString("fa-IR")}٪ فعال` : "غیرفعال"}
        </span>
      </Card>

      {/* Active Subscription */}
      {activeSubscription && (
        <Card className="border-success/40 bg-success-bg/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CreditCard className="h-6 w-6 text-success" />
              <div>
                <p className="font-bold text-success">
                  اشتراک فعال: {activeSubscription.plan.name} ({PLAN_INTERVAL_LABELS[activeSubscription.plan.interval]})
                </p>
                <p className="text-xs text-muted">
                  تاریخ شروع: {formatTehranDay(tehranDate(activeSubscription.startsAt))} · اعتبار تا:{" "}
                  <strong>{formatTehranDay(tehranDate(activeSubscription.endsAt))}</strong>
                </p>
              </div>
            </div>
            <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-bold text-success">فعال</span>
          </div>
        </Card>
      )}

      {/* Plans Grid */}
      {!monetization.enableSubscriptions ? (
        <Card className="text-sm text-muted">
          فروش پلن‌های اشتراک در حال حاضر توسط مدیر کل سایت غیرفعال شده است و عضویت سالن‌ها بدون نیاز به خرید پلن فعال است.
        </Card>
      ) : activePlans.length === 0 ? (
        <Card className="text-sm text-muted">هنوز پلن اشتراکی تعریف نشده است.</Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {activePlans.map((plan) => {
            const features = Array.isArray(plan.features) ? (plan.features as string[]) : [];
            return (
              <Card
                key={plan.id}
                className={`flex flex-col justify-between gap-5 ${plan.isFeatured ? "border-accent ring-1 ring-accent" : ""}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">
                      {PLAN_INTERVAL_LABELS[plan.interval]}
                    </span>
                    {plan.isFeatured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent-text">
                        <Sparkles className="h-3 w-3" />
                        پیشنهاد ویژه
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-black">{plan.name}</h3>
                    <p className="mt-1 text-2xl font-black text-accent-text">{formatMoney(plan.priceRials, "TOMAN")}</p>
                    <p className="mt-1 text-xs text-muted">
                      مدت اعتبار: {plan.durationDays.toLocaleString("fa-IR")} روز ·{" "}
                      {plan.maxStylists ? `تا ${plan.maxStylists.toLocaleString("fa-IR")} آرایشگر زیرمجموعه` : "آرایشگر زیرمجموعه نامحدود"}
                    </p>
                  </div>
                  {plan.description && <p className="text-sm text-muted">{plan.description}</p>}
                  {features.length > 0 && (
                    <ul className="space-y-1.5 text-sm">
                      {features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <SubscribeButton planId={plan.id} isFeatured={plan.isFeatured} />
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
