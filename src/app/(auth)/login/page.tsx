import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/current-user";
import { dashboardPathFor } from "@/lib/auth/roles";
import { safeRedirectPath } from "@/lib/validation";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ورود", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
  const { next } = await searchParams;
  const safeNext = next ? safeRedirectPath(next, "") || undefined : undefined;
  return (
    <Card>
      <h1 className="text-2xl font-bold">ورود به حساب</h1>
      <p className="mt-1 mb-6 text-sm text-muted">با شماره موبایل و رمز عبور وارد شوید.</p>
      <LoginForm next={safeNext} />
      <p className="mt-6 text-center text-sm text-muted">
        حساب ندارید؟{" "}
        <Link href="/register" className="font-medium text-accent-text hover:underline">
          ثبت‌نام کنید
        </Link>
      </p>
    </Card>
  );
}
