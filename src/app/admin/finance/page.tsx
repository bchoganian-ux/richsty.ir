import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { financeOverview } from "@/lib/finance/queries";
import { getFinanceSettings } from "@/lib/finance/settlements";
import { onlinePaymentEnabled } from "@/lib/payments/service";
import { getPriceUnit } from "@/lib/catalog/queries";
import { toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { walletLabel } from "@/components/finance/finance-ui";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "امور مالی", robots: { index: false } };

export default async function FinancePage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance");
  if (forbidden) return <Forbidden />;
  const [o, settings, unit] = await Promise.all([financeOverview(), getFinanceSettings(), getPriceUnit()]);
  const gateway = onlinePaymentEnabled();
  return (
    <>
      <AdminPageHeader title="امور مالی" description="دفتر کل دوطرفه: هر جابه‌جایی پول یک تراکنش با ردیف‌های هم‌جمع صفر است و هرگز ویرایش یا حذف نمی‌شود." />
      <div className="space-y-4">
        {!gateway && (
          <div data-testid="gateway-off">
            <Alert>درگاه پرداخت آنلاین پیکربندی نشده است. مشتری‌ها فعلاً نمی‌توانند آنلاین پرداخت کنند؛ پرداخت‌ها را از صفحه سفارش یا رزرو به‌صورت دستی (با توضیح) ثبت کنید.</Alert>
          </div>
        )}
        {settings.salonCommissionPercent === null && (
          <Alert>درصد کمیسیون تعیین نشده است؛ تسویه خودکار سهم آرایشگرها خاموش است. (تنظیمات مالی)</Alert>
        )}
        <Card className="space-y-2" data-testid="reconcile">
          <h2 className="font-bold">کنترل دفتر کل</h2>
          {o.reconcile.ok ? (
            <p className="text-sm text-success" data-testid="reconcile-ok">
              سازگار است: {toPersianDigits(String(o.reconcile.checkedWallets))} کیف پول و {toPersianDigits(String(o.reconcile.checkedTransactions))} تراکنش بررسی شد.
            </p>
          ) : (
            <div className="space-y-1 text-sm text-danger" data-testid="reconcile-problems">
              <p>ناسازگاری پیدا شد. دفتر کل را ویرایش نکنید؛ علت را بررسی و با تراکنش اصلاحی جبران کنید.</p>
              {o.reconcile.walletMismatches.map((m) => (
                <p key={m.walletId} dir="ltr">
                  {m.key}: cached {m.cachedBalance} ≠ ledger {m.ledgerSum}
                </p>
              ))}
              {o.reconcile.unbalancedTransactions.map((t) => (
                <p key={t.transactionId} dir="ltr">
                  {t.idempotencyKey}: sum {t.sum}, entries {t.entries}
                </p>
              ))}
            </div>
          )}
        </Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="wallet-totals">
          {o.wallets.map((w) => (
            <Card key={w.type} className="p-4">
              <p className="text-sm text-muted">
                {walletLabel(w.type)} {w.count > 1 && `(${toPersianDigits(String(w.count))} کیف پول)`}
              </p>
              <p className="mt-1 text-xl font-bold" dir="ltr">
                {formatMoney(w.total, unit)}
              </p>
            </Card>
          ))}
          {o.wallets.length === 0 && <Card className="text-sm text-muted">هنوز تراکنشی ثبت نشده است.</Card>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/admin/finance/settlements?status=PENDING" className="block">
            <Card className="p-4 hover:border-accent">
              تسویه‌های پرداخت‌نشده: {toPersianDigits(String(o.pendingSettlements.count))} ({formatMoney(o.pendingSettlements.total, unit)})
            </Card>
          </Link>
          <Link href="/admin/finance/refunds" className="block">
            <Card className="p-4 hover:border-accent">بازپرداخت‌های در انتظار: {toPersianDigits(String(o.pendingRefunds))}</Card>
          </Link>
        </div>
      </div>
    </>
  );
}
