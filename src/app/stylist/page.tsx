import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { DashboardShell } from "@/components/dashboard-shell";

export const metadata: Metadata = { title: "داشبورد آرایشگر", robots: { index: false } };

export default async function StylistPage() {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist");
  if (forbidden) return <Forbidden />;
  return <DashboardShell title="داشبورد آرایشگر" subtitle={`خوش آمدید، ${user.name}`} />;
}
