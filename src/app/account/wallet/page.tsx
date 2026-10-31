import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { myPayments, myWallet } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { BalanceCard, EntryList, PAYMENT_STATUS_LABELS } from "@/components/finance/finance-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "کیف پول", robots: { index: false } };

export default async function CustomerWalletPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account/wallet");
  if (forbidden) return <Forbidden />;
  const [wallet, payments, unit] = await Promise.all([myWallet(user.id, "CUSTOMER"), myPayments(user.id), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="کیف پول و پرداخت‌ها" />
      <div className="space-y-6">
        <BalanceCard label="موجودی کیف پول" value={wallet.balance} unit={unit} note="بازپرداخت‌هایی که به کیف پول واریز می‌شوند اینجا دیده می‌شوند. قوانین استفاده از موجودی هنوز توسط مجموعه تعیین نشده است." />
        <section className="space-y-3">
          <h2 className="font-bold">تراکنش‌های کیف پول</h2>
          <EntryList entries={wallet.entries} unit={unit} empty="تراکنشی ثبت نشده است." />
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">پرداخت‌های آنلاین</h2>
          {payments.length === 0 ? (
            <Card className="text-sm text-muted">پرداخت آنلاینی ثبت نشده است.</Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm" data-testid="payment-list">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3" data-testid="payment-row">
                    <Link href={p.purpose === "ORDER" ? `/account/orders/${p.orderId}` : `/account/bookings/${p.bookingId}`} className="flex-1 font-medium hover:text-accent-text">
                      {p.purpose === "ORDER" ? "سفارش فروشگاه" : "نوبت"}
                    </Link>
                    <span className="text-xs text-muted">{formatJalaliDateTime(p.createdAt)}</span>
                    <span>{formatMoney(p.amountRials, unit)}</span>
                    <span className="text-xs" data-testid="payment-status">
                      {PAYMENT_STATUS_LABELS[p.status]}
                    </span>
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
