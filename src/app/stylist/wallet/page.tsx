import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { mySettlements, myWallet } from "@/lib/finance/queries";
import { getFinanceSettings } from "@/lib/finance/settlements";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { BalanceCard, EntryList } from "@/components/finance/finance-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "کیف پول و تسویه", robots: { index: false } };

export default async function StylistWalletPage() {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist/wallet");
  if (forbidden) return <Forbidden />;
  const [wallet, settlements, settings, unit] = await Promise.all([myWallet(user.id, "STYLIST"), mySettlements(user.id), getFinanceSettings(), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="کیف پول و تسویه" />
      <div className="space-y-6">
        <BalanceCard label="سهم پرداخت‌نشده شما" value={wallet.balance} unit={unit} note={settings.allowStylistWithdrawal ? undefined : "درخواست برداشت فعال نیست؛ پرداخت سهم شما توسط مدیر ثبت می‌شود."} />
        {settings.salonCommissionPercent === null && (
          <Card className="text-sm text-muted" data-testid="settlement-off">
            محاسبه خودکار سهم آرایشگر هنوز فعال نیست (درصد کمیسیون توسط مدیر تعیین نشده است).
          </Card>
        )}
        <section className="space-y-3">
          <h2 className="font-bold">تسویه‌ها</h2>
          {settlements.length === 0 ? (
            <Card className="text-sm text-muted" data-testid="settlements-empty">
              تسویه‌ای ثبت نشده است.
            </Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm" data-testid="settlement-list">
                {settlements.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3" data-testid="settlement-row">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{s.booking.itemName}</span>
                      <span className="block text-xs text-muted">
                        مبلغ {formatMoney(s.grossRials, unit)} · سهم سالن {toPersianDigits(String(s.salonCommissionPercent))}٪ · {formatJalaliDateTime(s.createdAt)}
                      </span>
                    </span>
                    <span className="font-medium">{formatMoney(s.netRials, unit)}</span>
                    <span className="text-xs">{s.status === "PAID" ? `پرداخت‌شده${s.payoutReference ? ` (${s.payoutReference})` : ""}` : "در انتظار پرداخت"}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">تراکنش‌ها</h2>
          <EntryList entries={wallet.entries} unit={unit} empty="تراکنشی ثبت نشده است." />
        </section>
      </div>
    </>
  );
}
