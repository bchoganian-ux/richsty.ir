import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ExternalLink, Star, Users } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { getAdminSalonsList, getMonetizationSettings } from "@/lib/salons/queries";
import { updateSalonAdminAction } from "@/lib/salons/actions";
import { PLAN_INTERVAL_LABELS, SALON_GENDER_LABELS, SALON_STATUS_LABELS } from "@/lib/salons/schema";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "مدیریت سالن‌ها و آرایشگاه‌ها", robots: { index: false } };

export default async function AdminSalonsPage() {
  await requireRolePage(["SUPER_ADMIN"], "/admin/salons");
  const [salons, monetization] = await Promise.all([getAdminSalonsList(), getMonetizationSettings()]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">مدیریت سالن‌ها و آرایشگاه‌های مشهد</h1>
          <p className="mt-1 text-sm text-muted">
            تأیید و مدیریت سالن‌های زنانه و مردانه، تعیین سالن‌های برگزیده صفحه اصلی و تنظیم درصد اختصاصی پلتفرم برای هر سالن
          </p>
        </div>
        <Link href="/admin/monetization" className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent">
          تنظیمات پلن‌ها و درآمدزایی ←
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="space-y-1">
          <span className="text-xs text-muted">کل سالن‌ها</span>
          <p className="text-2xl font-black">{salons.length.toLocaleString("fa-IR")}</p>
        </Card>
        <Card className="space-y-1">
          <span className="text-xs text-muted">آرایشگاه‌های مردانه</span>
          <p className="text-2xl font-black">{salons.filter((s) => s.gender === "MEN").length.toLocaleString("fa-IR")}</p>
        </Card>
        <Card className="space-y-1">
          <span className="text-xs text-muted">آرایشگاه‌های زنانه</span>
          <p className="text-2xl font-black">{salons.filter((s) => s.gender === "WOMEN").length.toLocaleString("fa-IR")}</p>
        </Card>
      </div>

      <div className="space-y-4">
        {salons.length === 0 ? (
          <Card className="text-sm text-muted">هنوز سالنی در پلتفرم ثبت نشده است.</Card>
        ) : (
          salons.map((salon) => {
            const activeSub = salon.subscriptions[0];
            return (
              <Card key={salon.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="h-4 w-4 text-accent-text" />
                      <h2 className="text-lg font-bold">{salon.name}</h2>
                      <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-medium text-accent-text">
                        {SALON_GENDER_LABELS[salon.gender]}
                      </span>
                      <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">
                        {SALON_STATUS_LABELS[salon.status]}
                      </span>
                      {salon.isFeatured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success">
                          <Star className="h-3 w-3" />
                          برگزیده
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      مدیر سالن: <strong>{salon.owner.name}</strong> (<span dir="ltr">{salon.owner.phone}</span>) · محله:{" "}
                      <strong>{salon.neighborhood || "—"}</strong>
                    </p>
                    <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {salon._count.members.toLocaleString("fa-IR")} آرایشگر زیرمجموعه
                      </span>
                      <span>· {salon._count.services.toLocaleString("fa-IR")} خدمت</span>
                      <span>· {salon._count.bookings.toLocaleString("fa-IR")} نوبت</span>
                      <span>
                        · اشتراک:{" "}
                        {activeSub ? (
                          <strong className="text-success">
                            {activeSub.plan.name} ({PLAN_INTERVAL_LABELS[activeSub.plan.interval]})
                          </strong>
                        ) : (
                          "بدون پلن فعال"
                        )}
                      </span>
                    </p>
                  </div>
                  <Link
                    href={`/salons/${salon.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                  >
                    مشاهده صفحه سالن
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <form action={updateSalonAdminAction} className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
                  <input type="hidden" name="salonId" value={salon.id} />

                  <label className="space-y-1 text-xs">
                    <span className="block text-muted">وضعیت سالن</span>
                    <select name="status" defaultValue={salon.status} className="rounded-lg border border-border bg-bg px-3 py-1.5 text-sm">
                      <option value="ACTIVE">فعال</option>
                      <option value="PENDING">در انتظار تأیید</option>
                      <option value="SUSPENDED">معلق</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="block text-muted">
                      درصد پلتفرم اختصاصی (خالی = پیش‌فرض {monetization.platformCommissionPercent}٪)
                    </span>
                    <input
                      name="platformCommissionPercent"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={salon.platformCommissionPercent ?? ""}
                      placeholder={`${monetization.platformCommissionPercent}`}
                      className="w-40 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm"
                    />
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2 text-xs">
                    <input type="checkbox" name="isFeatured" defaultChecked={salon.isFeatured} className="accent-accent" />
                    نمایش در سالن‌های برگزیده صفحه اصلی
                  </label>

                  <Button type="submit" size="sm">
                    ذخیره تغییرات
                  </Button>
                </form>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
