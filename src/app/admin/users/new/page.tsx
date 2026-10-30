import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { CreateUserForm } from "../user-forms";

export const metadata: Metadata = { title: "کاربر جدید", robots: { index: false } };

export default async function NewUserPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/users/new");
  if (forbidden) return <Forbidden />;
  return (
    <>
      <AdminPageHeader title="کاربر جدید" description="ساخت حساب برای مشتری، آرایشگر یا مدیر." />
      <Card className="max-w-2xl">
        <CreateUserForm />
      </Card>
    </>
  );
}
