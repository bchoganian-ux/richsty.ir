import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { applicationQuerySchema } from "@/lib/applications/schema";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ApplicationList } from "@/components/applications/application-views";

export const metadata: Metadata = { title: "درخواست‌های همکاری", robots: { index: false } };

export default async function AdminApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRolePage(["SUPER_ADMIN"], "/admin/applications");
  const raw = await searchParams;
  const q = applicationQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  return (
    <>
      <AdminPageHeader title="درخواست‌های همکاری" description="درخواست‌های فرم «همکاری با ما». تأیید، حساب آرایشگر را می‌سازد." />
      <ApplicationList base="/admin/applications" q={q} />
    </>
  );
}
