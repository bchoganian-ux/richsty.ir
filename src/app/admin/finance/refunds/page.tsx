import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listRefunds } from "@/lib/finance/queries";
import { getFinanceSettings } from "@/lib/finance/settlements";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Amount, walletLabel } from "@/components/finance/finance-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "بازپرداخت‌ها", robots: { index: false } };

export default async function RefundsPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/refunds");
  if (forbidden) return <Forbidden />;
  const [r, settings, unit] = await Promise.all([listRefunds(), getFinanceSettings(), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="بازپرداخت‌ها" description="بازپرداخت فقط توسط مدیر و فقط یک بار ثبت می‌شود (به کیف پول مشتری یا خارج از سیستم)." />
      <div className="space-y-6">
        <Card className="space-y-2 text-sm">
          <h2 className="font-bold">قوانین بازپرداخت</h2>
          <p className="whitespace-pre-line text-muted">{settings.refundPolicyText ?? "هنوز توسط مدیر تعیین نشده است."}</p>
        </Card>
        <section className="space-y-3">
          <h2 className="font-bold">در انتظار ثبت</h2>
          {r.orders.length + r.bookings.length === 0 ? (
            <Card className="text-sm text-muted">موردی در انتظار نیست.</Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm" data-testid="pending-refunds">
                {r.orders.map((o) => (
                  <li key={o.id} className="flex flex-wrap justify-between gap-2 p-3">
                    <Link href={`/admin/orders/${o.id}`} className="font-medium hover:text-accent-text">
                      سفارش · {o.customer.name}
                    </Link>
                    <span>{formatMoney(o.totalRials, unit)}</span>
                  </li>
                ))}
                {r.bookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap justify-between gap-2 p-3">
                    <Link href={`/admin/bookings/${b.id}`} className="font-medium hover:text-accent-text">
                      رزرو {b.itemName} · {b.customer.name}
                    </Link>
                    <span>{formatMoney(b.priceRials, unit)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">بازپرداخت‌های ثبت‌شده</h2>
          {r.done.length === 0 ? (
            <Card className="text-sm text-muted">بازپرداختی ثبت نشده است.</Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm">
                {r.done.map((t) => (
                  <li key={t.id} className="space-y-1 p-3">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span>{t.description}</span>
                      <span className="text-xs text-muted">{formatJalaliDateTime(t.createdAt)}</span>
                    </p>
                    {t.entries.map((e, i) => (
                      <p key={i} className="flex justify-between gap-2 text-xs">
                        <span>{walletLabel(e.wallet.type)}</span>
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
