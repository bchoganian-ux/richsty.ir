import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { formatMoney } from "@/lib/money";
import { formatTehranDay, formatTehranTime, tehranDate } from "@/lib/booking/time";
import { STATUS_LABELS } from "@/lib/booking/state-machine";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "نوبت‌های سالن", robots: { index: false } };

export default async function SalonBookingsPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon/bookings");
  const data = await getSalonOwnerDashboard(user.id);
  if (!data) return <Card>سالن پیدا نشد.</Card>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">نوبت‌های سالن {data.salon.name}</h1>
        <p className="mt-1 text-sm text-muted">تمامی نوبت‌های رزروشده برای آرایشگران و لاین‌های زیرمجموعه سالن شما</p>
      </div>

      <Card>
        {data.recentBookings.length === 0 ? (
          <p className="text-sm text-muted">هنوز نوبتی برای این سالن ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th className="py-2">خدمت</th>
                  <th className="py-2">مشتری</th>
                  <th className="py-2">شماره تماس</th>
                  <th className="py-2">آرایشگر / لاین</th>
                  <th className="py-2">تاریخ و ساعت</th>
                  <th className="py-2">مبلغ</th>
                  <th className="py-2">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recentBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 font-medium">{b.itemName}</td>
                    <td className="py-3">{b.customer.name}</td>
                    <td className="py-3 font-mono text-xs" dir="ltr">{b.customer.phone}</td>
                    <td className="py-3">
                      {b.stylist.name}
                      {b.stylist.lineTitle && <span className="block text-xs text-muted">{b.stylist.lineTitle}</span>}
                    </td>
                    <td className="py-3 text-xs text-muted">
                      {formatTehranDay(tehranDate(b.startsAt))} · {formatTehranTime(b.startsAt)}
                    </td>
                    <td className="py-3 font-medium">{formatMoney(b.priceRials, "TOMAN")}</td>
                    <td className="py-3 text-xs">{STATUS_LABELS[b.status]}</td>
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
