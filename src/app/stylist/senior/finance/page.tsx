import type { Metadata } from "next";
import Link from "next/link";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { financeOverview, LEDGER_TYPE_LABELS, LEDGER_TYPES, ledgerQuerySchema, listLedger, listSettlements } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Amount, walletLabel } from "@/components/finance/finance-ui";
import { ReadOnlyNote, SeniorTabs } from "@/components/senior/senior-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "حسابداری", robots: { index: false } };

// Read-only accounting for the senior stylist: balances, settlements and the ledger.
// No reversals, refunds, settlement payouts, CSV export or finance settings (those stay with the admin).
export default async function SeniorFinancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeniorStylistPage("/stylist/senior/finance");
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const q = { ...ledgerQuerySchema.parse(raw), q: "" }; // type filter + paging only
  const [o, settlements, ledger, unit] = await Promise.all([financeOverview(), listSettlements(undefined), listLedger(q), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="حسابداری" description="دفتر کل دوطرفه سالن. فقط مشاهده." />
      <SeniorTabs active="finance" />
      <ReadOnlyNote />
      <div className="space-y-6" data-testid="senior-finance">
        <Card className="space-y-1">
          <h2 className="font-bold">کنترل دفتر کل</h2>
          <p className={o.reconcile.ok ? "text-sm text-success" : "text-sm text-danger"} data-testid={o.reconcile.ok ? "reconcile-ok" : "reconcile-problems"}>
            {o.reconcile.ok ? `سازگار است (${toPersianDigits(String(o.reconcile.checkedTransactions))} تراکنش).` : "ناسازگاری پیدا شد؛ به مدیر سالن اطلاع دهید."}
          </p>
        </Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="wallet-totals">
          {o.wallets.map((w) => (
            <Card key={w.type} className="p-4">
              <p className="text-sm text-muted">{walletLabel(w.type)}</p>
              <p className="mt-1 text-xl font-bold" dir="ltr">{formatMoney(w.total, unit)}</p>
            </Card>
          ))}
          {o.wallets.length === 0 && <Card className="text-sm text-muted">هنوز تراکنشی ثبت نشده است.</Card>}
          <Card className="p-4">
            <p className="text-sm text-muted">تسویه‌های پرداخت‌نشده ({toPersianDigits(String(o.pendingSettlements.count))})</p>
            <p className="mt-1 text-xl font-bold" dir="ltr">{formatMoney(o.pendingSettlements.total, unit)}</p>
          </Card>
        </div>

        <section className="space-y-2">
          <h2 className="font-bold">تسویه آرایشگرها</h2>
          {settlements.length === 0 ? (
            <Card className="text-sm text-muted">تسویه‌ای ثبت نشده است.</Card>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-border text-sm" data-testid="senior-settlements">
                {settlements.slice(0, 50).map((s) => (
                  <li key={s.id} className="flex flex-wrap justify-between gap-2 p-3">
                    <Link href={`/stylist/senior/bookings/${s.bookingId}`} className="hover:text-accent-text">
                      {s.stylist.name} · {s.booking.itemName}
                    </Link>
                    <span>
                      {formatMoney(s.netRials, unit)} · {s.status === "PAID" ? "پرداخت‌شده" : "پرداخت‌نشده"}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-bold">دفتر کل</h2>
          <form method="get" className="flex flex-wrap items-end gap-2" role="search">
            <label className="space-y-1 text-sm">
              <span className="block">نوع</span>
              <select name="type" defaultValue={q.type ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
                <option value="">همه</option>
                {LEDGER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LEDGER_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" size="sm" variant="secondary">
              اعمال
            </Button>
          </form>
          {ledger.rows.length === 0 && <Card className="text-sm text-muted">تراکنشی پیدا نشد.</Card>}
          {ledger.rows.map((t) => (
            <Card key={t.id} className="space-y-2 p-4" data-testid="ledger-row">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{LEDGER_TYPE_LABELS[t.type]}</span>
                <span className="text-xs text-muted">{formatJalaliDateTime(t.createdAt)}</span>
              </div>
              <p className="text-xs text-muted">{t.description}</p>
              <ul className="space-y-1 text-sm">
                {t.entries.map((e, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2">
                    <span>
                      {walletLabel(e.wallet.type)}
                      {e.wallet.owner && ` · ${e.wallet.owner.name}`}
                    </span>
                    <Amount value={e.amount} unit={unit} />
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          <Pagination page={q.page} pages={ledger.pages} base="/stylist/senior/finance" params={{ type: q.type }} />
        </section>
      </div>
    </>
  );
}
