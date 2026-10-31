import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { currentConsentText, getPortfolioSettings } from "@/lib/portfolio/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { PortfolioSettingsForm } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "تنظیمات نمونه‌کار", robots: { index: false } };

export default async function PortfolioSettingsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/portfolio/settings");
  if (forbidden) return <Forbidden />;
  const [s, text] = await Promise.all([getPortfolioSettings(), currentConsentText()]);
  return (
    <>
      <AdminPageHeader title="تنظیمات نمونه‌کار" description="متن رضایت‌نامه نسخه‌دار است؛ هر رضایت با شماره نسخه متنی که مشتری دیده ثبت می‌شود." />
      <Card className="max-w-2xl">
        <PortfolioSettingsForm s={s} consentText={text.body} version={text.version} />
      </Card>
    </>
  );
}
