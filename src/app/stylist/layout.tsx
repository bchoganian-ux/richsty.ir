import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";

// The sidebar is shown to stylists only; every page still checks the role itself.
export default async function StylistLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (user?.role !== "STYLIST" || user.mustChangePassword) return children;
  return (
    <DashboardLayout variant={user.isSeniorStylist ? "senior" : "stylist"} navLabel="منوی پنل آرایشگر">
      {children}
    </DashboardLayout>
  );
}
