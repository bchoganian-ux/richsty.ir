import type { Metadata } from "next";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { applicationQuerySchema } from "@/lib/applications/schema";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ApplicationList } from "@/components/applications/application-views";
import { SeniorTabs } from "@/components/senior/senior-ui";

export const metadata: Metadata = { title: "درخواست‌های همکاری", robots: { index: false } };

export default async function SeniorApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeniorStylistPage("/stylist/senior/applications");
  const raw = await searchParams;
  const q = applicationQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  return (
    <>
      <AdminPageHeader title="درخواست‌های همکاری" description="تأیید یا رد درخواست‌های «همکاری با ما». تأیید، حساب آرایشگر را می‌سازد." />
      <SeniorTabs active="applications" />
      <ApplicationList base="/stylist/senior/applications" q={q} />
    </>
  );
}
