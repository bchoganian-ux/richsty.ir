import type { Metadata } from "next";
import type { Role } from "@/generated/prisma/enums";
import { requireRolePage } from "@/lib/auth/guard";
import { formatJalaliDateTime } from "@/lib/format";
import { db } from "@/lib/db";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { ProfileForm } from "./profile-form";
import { ChangePasswordForm } from "./change-password-form";

// Profile and security pages, shared by every role area (/account, /stylist, /admin).

export const profileMetadata: Metadata = { title: "پروفایل", robots: { index: false } };
export const securityMetadata: Metadata = { title: "امنیت حساب", robots: { index: false } };

export async function ProfilePage({ role, path }: { role: Role; path: string }) {
  const { user, forbidden } = await requireRolePage([role], path);
  if (forbidden) return <Forbidden />;
  return (
    <>
      <AdminPageHeader title="پروفایل" description="اطلاعات حساب کاربری شما." />
      <Card className="max-w-xl">
        <ProfileForm user={{ name: user.name, phone: user.phone, email: user.email }} />
      </Card>
    </>
  );
}

export async function SecurityPage({ role, path, children }: { role: Role; path: string; children?: React.ReactNode }) {
  const { user, forbidden } = await requireRolePage([role], path);
  if (forbidden) return <Forbidden />;
  const sessions = await db.session.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true, userAgent: true } });
  return (
    <>
      <AdminPageHeader title="امنیت حساب" />
      <div className="space-y-6">
        {children}
        <Card className="max-w-xl space-y-4">
          <h2 className="font-bold">تغییر رمز عبور</h2>
          <ChangePasswordForm />
        </Card>
        <Card className="max-w-xl space-y-3">
          <h2 className="font-bold">نشست‌های فعال</h2>
          <ul className="space-y-2 text-sm text-muted" data-testid="session-list">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2">
                <span className="truncate" dir="ltr">
                  {s.userAgent?.slice(0, 60) ?? "—"}
                </span>
                <span>{formatJalaliDateTime(s.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
