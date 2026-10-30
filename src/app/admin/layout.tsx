import type { ReactNode } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasRole } from "@/lib/auth/roles";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";

// Layout only decides whether to show the admin sidebar. Each page and each
// server action does its own role check (layouts do not protect pages).
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!hasRole(user?.role, ["SUPER_ADMIN"]) || user?.mustChangePassword) return children;
  const banner = !user!.twoFactorEnabled && (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-danger/40 bg-danger-bg p-4 text-sm" role="status" data-testid="twofa-banner">
      <ShieldAlert className="h-5 w-5 shrink-0 text-danger" aria-hidden />
      <p className="flex-1">ورود دومرحله‌ای برای حساب مدیر شما فعال نیست. برای امنیت بیشتر آن را فعال کنید.</p>
      <Link href="/admin/security" className="font-medium text-accent-text underline underline-offset-4">
        فعال‌سازی
      </Link>
    </div>
  );
  return (
    <DashboardLayout variant="admin" navLabel="منوی پنل مدیریت" banner={banner}>
      {children}
    </DashboardLayout>
  );
}
