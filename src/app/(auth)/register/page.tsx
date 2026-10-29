import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/current-user";
import { dashboardPathFor } from "@/lib/auth/roles";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "ثبت‌نام", robots: { index: false } };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
  return (
    <Card>
      <h1 className="text-2xl font-bold">ساخت حساب کاربری</h1>
      <p className="mt-1 mb-6 text-sm text-muted">برای رزرو نوبت و پیگیری سفارش‌ها ثبت‌نام کنید.</p>
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-muted">
        حساب دارید؟{" "}
        <Link href="/login" className="font-medium text-accent-text hover:underline">
          وارد شوید
        </Link>
      </p>
    </Card>
  );
}
