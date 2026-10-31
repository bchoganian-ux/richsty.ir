import type { Metadata } from "next";
import { CalendarCheck, LifeBuoy, ShoppingBag, Wallet } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { LinkCard } from "@/components/dashboard/link-card";
import { db } from "@/lib/db";
import { FINAL_STATUSES } from "@/lib/booking/state-machine";
import { toPersianDigits } from "@/lib/format";

export const metadata: Metadata = { title: "داشبورد مشتری", robots: { index: false } };

export default async function AccountPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account");
  if (forbidden) return <Forbidden />;
  const [open, orders] = await Promise.all([
    db.booking.count({ where: { customerId: user.id, status: { notIn: FINAL_STATUSES } } }),
    db.order.count({ where: { customerId: user.id, status: { notIn: ["DELIVERED", "CANCELLED", "REFUNDED"] } } }),
  ]);
  return (
    <>
      <AdminPageHeader title="داشبورد مشتری" description={`خوش آمدید، ${user.name}`} />
      <div className="grid gap-4 md:grid-cols-2">
        <LinkCard href="/account/bookings" icon={CalendarCheck} title="نوبت‌های من" text={open ? `${toPersianDigits(String(open))} نوبت باز` : "نوبت بازی ندارید. از «رزرو نوبت» وقت بگیرید."} testId="overview-bookings" />
        <LinkCard href="/account/orders" icon={ShoppingBag} title="سفارش‌های من" text={orders ? `${toPersianDigits(String(orders))} سفارش در جریان` : "سفارش در جریانی ندارید."} testId="overview-orders" />
        <LinkCard href="/account/wallet" icon={Wallet} title="کیف پول و پرداخت‌ها" text="موجودی کیف پول، تراکنش‌ها و پرداخت‌های آنلاین." testId="overview-wallet" />
        <EmptyState icon={LifeBuoy} title="تیکت‌های پشتیبانی" text="درخواست‌های پشتیبانی و پاسخ‌ها اینجا نمایش داده می‌شود." phase="فازهای بعدی (پشتیبانی)" />
      </div>
    </>
  );
}
