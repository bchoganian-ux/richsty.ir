import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getUserForAdmin } from "@/lib/users/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { DeleteUserForm, EditUserForm, ResetPasswordForm, RoleForm, SeniorForm, StatusForm } from "../user-forms";

export const metadata: Metadata = { title: "جزئیات کاربر", robots: { index: false } };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 py-2">
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user: me, forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/users/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const data = await getUserForAdmin(id);
  if (!data) notFound();
  const { user: u, history } = data;
  const self = u.id === me.id;
  const editable = !u.deletedAt;
  return (
    <>
      <AdminPageHeader title={u.name} description={ROLE_LABELS[u.role]}>
        <Link href="/admin/users" className="text-sm text-accent-text underline underline-offset-4">
          بازگشت به فهرست
        </Link>
      </AdminPageHeader>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <dl className="divide-y divide-border text-sm" data-testid="user-detail">
            <Row label="موبایل">
              <span dir="ltr">{toPersianDigits(u.phone)}</span>
            </Row>
            <Row label="ایمیل">{u.email ?? "—"}</Row>
            <Row label="وضعیت">{u.deletedAt ? <StatusPill on={false} offLabel="حذف‌شده" /> : <StatusPill on={u.status === "ACTIVE"} onLabel="فعال" offLabel="غیرفعال" />}</Row>
            <Row label="تاریخ عضویت">{formatJalaliDateTime(u.createdAt)}</Row>
            <Row label="آخرین ورود موفق">{u.lastLoginAt ? formatJalaliDateTime(u.lastLoginAt) : "هرگز"}</Row>
            <Row label="نشست‌های فعال">{toPersianDigits(String(u._count.sessions))}</Row>
            <Row label="ورود دومرحله‌ای">{u.totpEnabledAt ? "فعال" : "غیرفعال"}</Row>
            <Row label="تغییر رمز الزامی">{u.mustChangePassword ? "بله" : "خیر"}</Row>
            {u.teamMember && (
              <Row label="پروفایل تیم">
                {u.teamMember.displayName} ({u.teamMember.isPublished ? "منتشرشده" : "پیش‌نویس"})
              </Row>
            )}
          </dl>
        </Card>
        <div className="space-y-6">
          {editable ? (
            <>
              <Card className="space-y-3">
                <h2 className="font-bold">ویرایش اطلاعات</h2>
                <EditUserForm user={{ id: u.id, name: u.name, phone: u.phone, email: u.email }} />
              </Card>
              {self ? (
                <Card className="text-sm text-muted">نقش، وضعیت و رمز حساب خودتان از این بخش تغییر نمی‌کند. رمز خود را از صفحه «امنیت» عوض کنید.</Card>
              ) : (
                <Card className="space-y-5">
                  <RoleForm id={u.id} role={u.role} />
                  {u.role === "STYLIST" && (
                    <div className="border-t border-border pt-4">
                      <p className="mb-2 text-sm text-muted">{u.isSeniorStylist ? "این حساب «آرایشگر ارشد» است." : "آرایشگر ارشد: دسترسی مشاهده امور مالی، همه سفارش‌ها و رزرو و برنامه همه آرایشگرها."}</p>
                      <SeniorForm id={u.id} senior={u.isSeniorStylist} />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-6 border-t border-border pt-4">
                    <StatusForm id={u.id} status={u.status} />
                    <ResetPasswordForm id={u.id} />
                    <DeleteUserForm id={u.id} />
                  </div>
                </Card>
              )}
            </>
          ) : (
            <Card className="text-sm text-muted">این کاربر حذف شده است (حذف نرم). اطلاعات و سوابق برای گزارش‌ها نگه داشته می‌شود.</Card>
          )}
        </div>
      </div>
      <Card className="mt-6 space-y-3">
        <h2 className="font-bold">رویدادهای اخیر</h2>
        <ul className="space-y-1 text-sm" data-testid="user-history">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap justify-between gap-2">
              <span dir="ltr" className="font-mono text-xs">
                {h.action}
              </span>
              <span className="text-muted">
                {h.actor?.name ?? "سیستم"} · {formatJalaliDateTime(h.createdAt)}
              </span>
            </li>
          ))}
          {history.length === 0 && <li className="text-muted">رویدادی ثبت نشده است.</li>}
        </ul>
        <Link href={`/admin/audit?actor=${encodeURIComponent(u.phone)}`} className="text-sm text-accent-text underline underline-offset-4">
          همه رویدادهای این کاربر به‌عنوان انجام‌دهنده
        </Link>
      </Card>
    </>
  );
}
