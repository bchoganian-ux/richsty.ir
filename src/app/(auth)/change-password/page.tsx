import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guard";
import { dashboardPathFor } from "@/lib/auth/roles";
import { Card } from "@/components/ui/card";
import { ChangePasswordForm } from "@/components/account/change-password-form";

export const metadata: Metadata = { title: "تغییر رمز عبور", robots: { index: false } };

/** Forced password change after an admin-created account or an admin reset. */
export default async function ForcedChangePasswordPage() {
  const user = await requireUser("/change-password", { allowPendingPasswordChange: true });
  // Nothing pending: the normal change-password form lives on the security page.
  if (!user.mustChangePassword) redirect(`${dashboardPathFor(user.role)}/security`);
  return (
    <Card>
      <h1 className="text-2xl font-bold">تغییر رمز عبور</h1>
      <p className="mt-1 mb-6 text-sm text-muted">برای ادامه، رمز موقت را به یک رمز جدید و شخصی تغییر دهید.</p>
      <ChangePasswordForm currentLabel="رمز موقت" />
    </Card>
  );
}
