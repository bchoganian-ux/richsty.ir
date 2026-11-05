import type { Metadata } from "next";
import { CalendarCheck, CalendarClock, Landmark, ShoppingBag } from "lucide-react";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { seniorOverview } from "@/lib/senior/queries";
import { toPersianDigits } from "@/lib/format";
import { AdminPageHeader } from "@/components/admin/page-header";
import { LinkCard } from "@/components/dashboard/link-card";
import { ReadOnlyNote, SeniorTabs } from "@/components/senior/senior-ui";

export const metadata: Metadata = { title: "آرایشگر ارشد", robots: { index: false } };

export default async function SeniorHomePage() {
  await requireSeniorStylistPage("/stylist/senior");
  const o = await seniorOverview();
  const fa = (n: number) => toPersianDigits(String(n));
  return (
    <>
      <AdminPageHeader title="آرایشگر ارشد" description="نمای کلی سالن. نوبت‌های خودتان در «رزرو تایم‌های من» جداست." />
      <SeniorTabs active="home" />
      <ReadOnlyNote />
      <div className="grid gap-4 sm:grid-cols-2" data-testid="senior-overview">
        <LinkCard href="/stylist/senior/bookings" icon={CalendarCheck} title="رزرو همه آرایشگرها" text={`${fa(o.upcoming)} نوبت پیش رو · ${fa(o.pendingReview)} در انتظار تأیید`} />
        <LinkCard href="/stylist/senior/schedules" icon={CalendarClock} title="حضور و عدم حضور" text={`برنامه کاری و زمان‌های عدم حضور ${fa(o.stylists)} آرایشگر`} />
        <LinkCard href="/stylist/senior/orders" icon={ShoppingBag} title="سفارش‌های فروشگاه" text={`${fa(o.openOrders)} سفارش باز`} />
        <LinkCard href="/stylist/senior/finance" icon={Landmark} title="حسابداری" text="موجودی‌ها، تسویه‌ها و دفتر کل (فقط مشاهده)" />
      </div>
    </>
  );
}
