import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ApplicationDetail } from "@/components/applications/application-views";
import { SeniorTabs } from "@/components/senior/senior-ui";

export const metadata: Metadata = { title: "درخواست همکاری", robots: { index: false } };

export default async function SeniorApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSeniorStylistPage(`/stylist/senior/applications/${encodeURIComponent(id)}`);
  const view = await ApplicationDetail({ id, base: "/stylist/senior/applications", admin: false });
  if (!view) notFound();
  return (
    <>
      <AdminPageHeader title="درخواست همکاری" />
      <SeniorTabs active="applications" />
      {view}
    </>
  );
}
