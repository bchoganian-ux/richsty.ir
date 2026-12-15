import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CalendarCheck, CreditCard, ExternalLink, Percent, Scissors, Users } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { PLAN_INTERVAL_LABELS, SALON_GENDER_LABELS, SALON_STATUS_LABELS } from "@/lib/salons/schema";
import { formatMoney } from "@/lib/money";
import { formatTehranDay, formatTehranTime, tehranDate } from "@/lib/booking/time";
import { STATUS_LABELS } from "@/lib/booking/state-machine";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "داشبورد مدیر سالن", robots: { index: false } };

export default async function SalonDashboardPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon");
  const data = await getSalonOwnerDashboard(user.id);

  if (!data) {
    return (
      <Card className="space-y-3">
        <h1 className="text-xl font-bold">سالنی به حساب شما متصل نیست</h1>
        <p className="text-sm text-muted">لطفاً با پشتیبانی سایت تماس بگیرید یا از صفحه ثبت سالن اقدام کنید.</p>
      </Card>
    );
  }

  const { salon, recentBookings, monetization, activeSubscription } = data;
  const effectivePlatformCommission = salon.platformCommissionPercent ?? monetization.platformCommissionPercent;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black">{salon.name}</h1>
            <span className="rounded-full bg-accent/15 px-3 py-0.5 text-xs font-medium text-accent-text">
              {SALON_GENDER_LABELS[salon.gender]}
            </span>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">
              {SALON_STATUS_LABELS[salon.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            {salon.city} · {salon.neighborhood || "محله ثبت نشده"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/salons/${salon.slug}`} variant="secondary" size="sm">
            <ExternalLink className="h-4 w-4" aria-hidden />
            صفحه عمومی سالن
          </ButtonLink>
          <ButtonLink href="/salon/stylists" size="sm">
            <Users className="h-4 w-4" aria-hidden />
            افزودن آرایشگر زیرمجموعه
          </ButtonLink>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>آرایشگران زیرمجموعه</span>
            <Users className="h-4 w-4 text-accent-text" />
          </div>
          <p className="text-2xl font-black">{salon._count.members.toLocaleString("fa-IR")} نفر</p>
          <Link href="/salon/stylists" className="text-xs text-accent-text hover:underline">
            مدیریت لاین‌ها و درصدها ←
          </Link>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>خدمات فعال سالن</span>
            <Scissors className="h-4 w-4 text-accent-text" />
          </div>
          <p className="text-2xl font-black">{salon._count.services.toLocaleString("fa-IR")} خدمت</p>
          <Link href="/salon/services" className="text-xs text-accent-text hover:underline">
            مدیریت خدمات و قیمت‌ها ←
          </Link>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>کل نوبت‌های ثبت‌شده</span>
            <CalendarCheck className="h-4 w-4 text-accent-text" />
          </div>
          <p className="text-2xl font-black">{salon._count.bookings.toLocaleString("fa-IR")} نوبت</p>
          <Link href="/salon/bookings" className="text-xs text-accent-text hover:underline">
            مشاهده همه نوبت‌ها ←
          </Link>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>سهم پیش‌فرض سالن</span>
            <Percent className="h-4 w-4 text-accent-text" />
          </div>
          <p className="text-2xl font-black">{salon.defaultStylistCommissionPercent.toLocaleString("fa-IR")}٪</p>
          <p className="text-xs text-muted">قابل تنظیم برای هر آرایشگر</p>
        </Card>
      </div>

      {/* Monetization status banner */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <CreditCard className="h-4 w-4 text-accent-text" />
            وضعیت اشتراک سالن
          </div>
          {!monetization.enableSubscriptions ? (
            <p className="text-sm text-muted">عضویت سالن‌ها در حال حاضر رایگان است (سیستم پلن اشتراک غیرفعال است).</p>
          ) : activeSubscription ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium text-success">
                پلن فعال: {activeSubscription.plan.name} ({PLAN_INTERVAL_LABELS[activeSubscription.plan.interval]})
              </p>
              <p className="text-xs text-muted">
                اعتبار تا: {formatTehranDay(tehranDate(activeSubscription.endsAt))}
              </p>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="text-muted">هنوز پلن اشتراک فعالی برای سالن خود انتخاب نکرده‌اید.</p>
              <ButtonLink href="/salon/subscription" size="sm" variant="secondary">
                مشاهده پلن‌های هفتگی، ماهانه و سالانه
              </ButtonLink>
            </div>
          )}
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <Building2 className="h-4 w-4 text-accent-text" />
            کمیسیون پلتفرم
          </div>
          {monetization.enablePlatformCommission ? (
            <p className="text-sm text-muted">
              سهم پلتفرم از نوبت‌های تکمیل‌شده این سالن:{" "}
              <strong className="text-text">{effectivePlatformCommission.toLocaleString("fa-IR")}٪</strong>
              {salon.platformCommissionPercent !== null ? " (نرخ اختصاصی سالن)" : " (نرخ عمومی پلتفرم)"}
            </p>
          ) : (
            <p className="text-sm text-muted">دریافت درصد کمیسیون پلتفرم در حال حاضر غیرفعال است (۰٪).</p>
          )}
        </Card>
      </div>

      {/* Recent bookings */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">آخرین نوبت‌های سالن</h2>
          <Link href="/salon/bookings" className="text-sm text-accent-text hover:underline">
            مشاهده همه
          </Link>
        </div>
        {recentBookings.length === 0 ? (
          <p className="text-sm text-muted">هنوز نوبتی برای آرایشگران این سالن ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="py-2">خدمت</th>
                  <th className="py-2">مشتری</th>
                  <th className="py-2">آرایشگر / لاین</th>
                  <th className="py-2">زمان</th>
                  <th className="py-2">مبلغ</th>
                  <th className="py-2">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentBookings.slice(0, 8).map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 font-medium">{b.itemName}</td>
                    <td className="py-2.5">{b.customer.name}</td>
                    <td className="py-2.5">
                      {b.stylist.name}
                      {b.stylist.lineTitle && <span className="ms-1 text-xs text-muted">({b.stylist.lineTitle})</span>}
                    </td>
                    <td className="py-2.5 text-xs text-muted">
                      {formatTehranDay(tehranDate(b.startsAt))} · {formatTehranTime(b.startsAt)}
                    </td>
                    <td className="py-2.5">{formatMoney(b.priceRials, "TOMAN")}</td>
                    <td className="py-2.5 text-xs">{STATUS_LABELS[b.status]}</td>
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
