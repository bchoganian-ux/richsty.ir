import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";

// The sidebar is shown to customers only; every page still checks the role itself.
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (user?.role !== "CUSTOMER" || user.mustChangePassword) return children;
  return (
    <DashboardLayout variant="customer" navLabel="منوی حساب کاربری">
      {children}
    </DashboardLayout>
  );
}
