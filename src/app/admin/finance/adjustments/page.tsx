import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listFinanceUsers, listLedger } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdjustmentForm } from "@/components/finance/finance-forms";
import { Amount, walletLabel } from "@/components/finance/finance-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "اصلاحیه‌ها", robots: { index: false } };

export default async function AdjustmentsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/adjustments");
  if (forbidden) return <Forbidden />;
  const [users, recent, unit] = await Promise.all([listFinanceUsers(), listLedger({ type: "ADJUSTMENT", q: "", page: 1 }), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="اصلاحیه‌های دستی" description="فقط مدیر کل، با دلیل الزامی؛ همه در گزارش رویدادها ثبت می‌شوند. برای اصلاح یک تراکنش اشتباه، از «برگشت تراکنش» در دفتر کل استفاده کنید." />
      <div className="space-y-6">
        <Card>{users.length === 0 ? <p className="text-sm text-muted">کاربری برای اصلاحیه وجود ندارد.</p> : <AdjustmentForm users={users} />}</Card>
        <section className="space-y-3">
          <h2 className="font-bold">اصلاحیه‌های اخیر</h2>
          {recent.rows.length === 0 ? (
            <Card className="text-sm text-muted">اصلاحیه‌ای ثبت نشده است.</Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm" data-testid="adjustment-list">
                {recent.rows.map((t) => (
                  <li key={t.id} className="space-y-1 p-3">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span>{t.description}</span>
                      <span className="text-xs text-muted">
                        {t.createdBy?.name} · {formatJalaliDateTime(t.createdAt)}
                      </span>
                    </p>
                    {t.entries
                      .filter((e) => e.wallet.type !== "ADJUSTMENTS")
                      .map((e, i) => (
                        <p key={i} className="flex justify-between gap-2 text-xs">
                          <span>
                            {walletLabel(e.wallet.type)} · {e.wallet.owner?.name}
                          </span>
                          <Amount value={e.amount} unit={unit} />
                        </p>
                      ))}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
