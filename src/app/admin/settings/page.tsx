import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { loadSiteSettings } from "@/lib/cms/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "تنظیمات سایت", robots: { index: false } };

export default async function SettingsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/settings");
  if (forbidden) return <Forbidden />;
  // Uncached read: the admin always edits the latest saved values.
  const settings = await loadSiteSettings();
  return (
    <>
      <AdminPageHeader title="تنظیمات سایت" description="این اطلاعات در هدر، فوتر و سئوی صفحه‌ها نمایش داده می‌شود." />
      <SettingsForm settings={settings} />
    </>
  );
}
