import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { DashboardShell } from "@/components/dashboard-shell";

export const metadata: Metadata = { title: "پنل مدیریت", robots: { index: false } };

export default async function AdminPage() {
  const { user, forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin");
  if (forbidden) return <Forbidden />;
  return <DashboardShell title="پنل مدیریت" subtitle={`خوش آمدید، ${user.name}`} />;
}
