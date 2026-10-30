import type { Metadata } from "next";
import { CalendarCheck, LifeBuoy, ShoppingBag, Wallet } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";

export const metadata: Metadata = { title: "داشبورد مشتری", robots: { index: false } };

export default async function AccountPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account");
  if (forbidden) return <Forbidden />;
  return (
    <>
      <AdminPageHeader title="داشبورد مشتری" description={`خوش آمدید، ${user.name}`} />
      <div className="grid gap-4 md:grid-cols-2">
        <EmptyState icon={CalendarCheck} title="نوبت‌های من" text="رزرو آنلاین نوبت و فهرست نوبت‌های شما اینجا نمایش داده می‌شود." phase="فاز چهار (رزرو نوبت)" />
        <EmptyState icon={ShoppingBag} title="سفارش‌های من" text="سفارش‌های فروشگاه اینجا نمایش داده می‌شود." phase="فازهای بعدی (فروشگاه)" />
        <EmptyState icon={Wallet} title="کیف پول" text="موجودی و تراکنش‌های کیف پول اینجا نمایش داده می‌شود." phase="فازهای بعدی (کیف پول و پرداخت)" />
        <EmptyState icon={LifeBuoy} title="تیکت‌های پشتیبانی" text="درخواست‌های پشتیبانی و پاسخ‌ها اینجا نمایش داده می‌شود." phase="فازهای بعدی (پشتیبانی)" />
      </div>
    </>
  );
}
