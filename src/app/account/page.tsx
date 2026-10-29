import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { DashboardShell } from "@/components/dashboard-shell";

export const metadata: Metadata = { title: "داشبورد مشتری", robots: { index: false } };

export default async function AccountPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account");
  if (forbidden) return <Forbidden />;
  return <DashboardShell title="داشبورد مشتری" subtitle={`خوش آمدید، ${user.name}`} />;
}
