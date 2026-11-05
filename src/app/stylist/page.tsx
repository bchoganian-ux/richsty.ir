import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CalendarCheck, Landmark, Wallet } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { LinkCard } from "@/components/dashboard/link-card";
import { FINAL_STATUSES } from "@/lib/booking/state-machine";
import { toPersianDigits } from "@/lib/format";
import { StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "داشبورد آرایشگر", robots: { index: false } };

export default async function StylistPage() {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist");
  if (forbidden) return <Forbidden />;
  // Only the member linked to this stylist's own account (read-only here; the admin edits it).
  const member = await db.teamMember.findUnique({
    where: { userId: user.id },
    select: { displayName: true, title: true, bio: true, specialties: true, isPublished: true },
  });
  const [open, pending] = await Promise.all([
    db.booking.count({ where: { stylistId: user.id, status: { notIn: FINAL_STATUSES } } }),
    db.booking.count({ where: { stylistId: user.id, status: "PENDING_STYLIST_REVIEW" } }),
  ]);
  const specialties = Array.isArray(member?.specialties) ? member.specialties.filter((s): s is string => typeof s === "string") : [];
  return (
    <>
      <AdminPageHeader title="داشبورد آرایشگر" description={`خوش آمدید، ${user.name}`} />
      <div className="space-y-6">
        <Card className="space-y-3" data-testid="team-profile">
          <h2 className="font-bold">پروفایل شما در صفحه تیم</h2>
          {member ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{member.displayName}</span>
                {member.title && <span className="text-sm text-accent-text">{member.title}</span>}
                <StatusPill on={member.isPublished} onLabel="نمایش در سایت" offLabel="نمایش داده نمی‌شود" />
              </div>
              {member.bio && <p className="whitespace-pre-line text-sm text-muted">{member.bio}</p>}
              {specialties.length > 0 && <p className="text-sm text-muted">تخصص‌ها: {specialties.join("، ")}</p>}
              <p className="text-xs text-muted">
                این بخش را مدیر ویرایش می‌کند.{" "}
                {member.isPublished && (
                  <Link href="/team" className="text-accent-text underline underline-offset-4">
                    مشاهده صفحه تیم
                  </Link>
                )}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">هنوز پروفایلی در صفحه تیم به حساب شما وصل نشده است. در صورت نیاز از مدیر بخواهید.</p>
          )}
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          <LinkCard href="/stylist/bookings" icon={CalendarCheck} title={user.isSeniorStylist ? "رزرو تایم‌های من" : "نوبت‌های من"} text={`${toPersianDigits(String(open))} نوبت باز، ${toPersianDigits(String(pending))} در انتظار تأیید شما`} testId="overview-bookings" />
          <LinkCard href="/stylist/schedule" icon={CalendarClock} title="برنامه کاری" text="ساعات کاری، استراحت و مرخصی." />
          {user.isSeniorStylist && <LinkCard href="/stylist/senior" icon={Landmark} title="آرایشگر ارشد" text="رزرو و برنامه همه آرایشگرها، سفارش‌ها و حسابداری (فقط مشاهده)." testId="overview-senior" />}
          <LinkCard href="/stylist/wallet" icon={Wallet} title="کیف پول و تسویه" text="سهم شما از نوبت‌های انجام‌شده و پرداخت‌ها." testId="overview-wallet" />
        </div>
      </div>
    </>
  );
}
