import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getFinanceSettings } from "@/lib/finance/settlements";
import { listStylistCommissions } from "@/lib/finance/queries";
import { onlinePaymentEnabled } from "@/lib/payments/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { FinanceSettingsForm, StylistCommissionForm } from "@/components/finance/finance-forms";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "تنظیمات مالی", robots: { index: false } };

export default async function FinanceSettingsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/settings");
  if (forbidden) return <Forbidden />;
  const [s, stylists] = await Promise.all([getFinanceSettings(), listStylistCommissions()]);
  return (
    <>
      <AdminPageHeader title="تنظیمات مالی" description="این قوانین تصمیم مدیر مجموعه است؛ تا تعیین نشوند، تسویه خودکار و برداشت خاموش‌اند." />
      <div className="space-y-6">
        <Card className="space-y-2 text-sm" data-testid="gateway-status">
          <h2 className="font-bold">درگاه پرداخت</h2>
          {onlinePaymentEnabled() ? (
            <p>درگاه آزمایشی (فقط محیط توسعه/تست) فعال است.</p>
          ) : (
            <Alert>هیچ درگاه واقعی پیکربندی نشده است. انتخاب درگاه (زرین‌پال، آیدی‌پی، درگاه بانکی) و اطلاعات پذیرنده با مدیر است.</Alert>
          )}
        </Card>
        <Card>
          <FinanceSettingsForm s={s} />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-bold">درصد سالن برای هر آرایشگر (اختیاری)</h2>
          {stylists.length === 0 ? (
            <p className="text-sm text-muted">حساب آرایشگری وجود ندارد.</p>
          ) : (
            <ul className="space-y-3">
              {stylists.map((st) => (
                <li key={st.id} className="flex flex-wrap items-end justify-between gap-2">
                  <span className="text-sm">{st.name}</span>
                  <StylistCommissionForm stylistId={st.id} percent={st.commission?.salonCommissionPercent ?? null} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
