import type { Metadata } from "next";
import Link from "next/link";
import { FileText, ListTree, ScrollText, Settings, Users } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { getUserMetrics } from "@/lib/users/queries";
import { toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "پنل مدیریت", robots: { index: false } };

const SECTIONS = [
  { href: "/admin/users", icon: Users, title: "کاربران", text: "ساخت حساب، نقش، فعال/غیرفعال، حذف نرم و رمز موقت." },
  { href: "/admin/audit", icon: ScrollText, title: "گزارش رویدادها", text: "ثبت همه تغییرهای حساس و ورودها." },
  { href: "/admin/settings", icon: Settings, title: "تنظیمات سایت", text: "نام مجموعه، تماس، آدرس، ساعات کاری، شبکه‌های اجتماعی، متن فوتر و سئو." },
  { href: "/admin/menus", icon: ListTree, title: "منوها", text: "لینک‌های منوی بالای سایت و فوتر." },
  { href: "/admin/pages", icon: FileText, title: "محتوا", text: "صفحه‌ها، صفحه اصلی، تیم، نمادهای اعتماد و پیام‌های تماس." },
];

function Metric({ label, value, hint, testId }: { label: string; value: number; hint: string; testId: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-black" data-testid={testId}>
        {toPersianDigits(String(value))}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

export default async function AdminPage() {
  const { user, forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin");
  if (forbidden) return <Forbidden />;
  const m = await getUserMetrics();
  return (
    <>
      <AdminPageHeader title="پنل مدیریت" description={`خوش آمدید، ${user.name}`} />
      <section aria-labelledby="metrics-title" className="mb-8">
        <h2 id="metrics-title" className="mb-3 font-bold">
          آمار کاربران
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="metrics">
          <Metric testId="m-total" label="کل کاربران" value={m.total} hint={`حساب‌های حذف‌نشده (${toPersianDigits(String(m.deleted))} حساب حذف‌شده جدا شمرده می‌شود).`} />
          <Metric testId="m-active" label="حساب‌های فعال" value={m.active} hint="وضعیت «فعال» و حذف‌نشده." />
          <Metric testId="m-login30" label="ورود در ۳۰ روز گذشته" value={m.loggedIn30d} hint="کاربرانی که در ۳۰ روز اخیر دست‌کم یک ورود موفق داشته‌اند (نه «آنلاین»)." />
          <Metric testId="m-customers" label="مشتری‌ها" value={m.customers} hint="نقش مشتری، حذف‌نشده." />
          <Metric testId="m-stylists" label="آرایشگرها" value={m.stylists} hint="نقش آرایشگر، حذف‌نشده." />
          <Metric testId="m-admins" label="مدیران کل" value={m.superAdmins} hint="نقش مدیر کل، حذف‌نشده." />
          <Metric testId="m-new7" label="ثبت‌نام ۷ روز اخیر" value={m.new7d} hint="حساب‌های ساخته‌شده در ۷ روز گذشته (حذف‌نشده)." />
          <Metric testId="m-new30" label="ثبت‌نام ۳۰ روز اخیر" value={m.new30d} hint="حساب‌های ساخته‌شده در ۳۰ روز گذشته (حذف‌نشده)." />
        </div>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="group">
            <Card className="h-full transition-colors group-hover:border-accent">
              <Icon className="h-6 w-6 text-accent-text" aria-hidden />
              <h2 className="mt-3 font-bold">{title}</h2>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
