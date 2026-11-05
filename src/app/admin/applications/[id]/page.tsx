import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ApplicationDetail } from "@/components/applications/application-views";

export const metadata: Metadata = { title: "درخواست همکاری", robots: { index: false } };

export default async function AdminApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRolePage(["SUPER_ADMIN"], `/admin/applications/${encodeURIComponent(id)}`);
  const view = await ApplicationDetail({ id, base: "/admin/applications", admin: true });
  if (!view) notFound();
  return (
    <>
      <AdminPageHeader title="درخواست همکاری" />
      {view}
    </>
  );
}
