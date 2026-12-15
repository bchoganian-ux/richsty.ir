import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";

export default async function SalonLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (user?.role !== "SALON_OWNER" || user.mustChangePassword) return children;
  return (
    <DashboardLayout variant="salon" navLabel="منوی پنل مدیر سالن">
      {children}
    </DashboardLayout>
  );
}
