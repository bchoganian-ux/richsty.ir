import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { LEDGER_TYPE_LABELS, LEDGER_TYPES, ledgerQuerySchema, listLedger } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Amount, walletLabel } from "@/components/finance/finance-ui";
import { ReverseTransactionForm } from "@/components/finance/finance-forms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "دفتر کل", robots: { index: false } };

const input = "h-10 w-full rounded-xl border border-border bg-surface px-2 text-sm";

export default async function LedgerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/ledger");
  if (forbidden) return <Forbidden />;
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const q = ledgerQuerySchema.parse(raw);
  const [{ rows, total, pages }, unit] = await Promise.all([listLedger(q), getPriceUnit()]);
  const params = { type: q.type, q: q.q, from: q.from, to: q.to };
  const exportQs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <AdminPageHeader title="دفتر کل" description={`${toPersianDigits(String(total))} تراکنش. مبالغ به ریال ذخیره شده‌اند.`}>
        <a href={`/admin/finance/ledger/export${exportQs ? `?${exportQs}` : ""}`} className="text-sm text-accent-text underline underline-offset-4" data-testid="csv-export">
          خروجی CSV (همین فیلتر)
        </a>
      </AdminPageHeader>
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" role="search" data-testid="ledger-filters">
        <label className="space-y-1 text-sm">
          <span className="block">نوع</span>
          <select name="type" defaultValue={q.type ?? ""} className={input}>
            <option value="">همه</option>
            {LEDGER_TYPES.map((t) => (
              <option key={t} value={t}>
                {LEDGER_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">جستجو (نام، موبایل، کلید، توضیح)</span>
          <input name="q" defaultValue={q.q} maxLength={60} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">از تاریخ (میلادی)</span>
          <input type="date" name="from" defaultValue={q.from} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">تا تاریخ (میلادی)</span>
          <input type="date" name="to" defaultValue={q.to} className={input} />
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      <div className="space-y-3" data-testid="ledger-list">
        {rows.length === 0 && <Card className="text-sm text-muted">تراکنشی پیدا نشد.</Card>}
        {rows.map((t) => (
          <Card key={t.id} className="space-y-2 p-4" data-testid="ledger-row">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">{LEDGER_TYPE_LABELS[t.type]}</span>
              <span className="text-xs text-muted">
                {formatJalaliDateTime(t.createdAt)}
                {t.createdBy && ` · ${t.createdBy.name}`}
              </span>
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
            <p className="break-all text-xs text-muted" dir="ltr">
              {t.idempotencyKey}
            </p>
            {t.type !== "REVERSAL" && !rows.some((r) => r.reversesId === t.id) && (
              <details>
                <summary className="cursor-pointer text-xs text-danger">برگشت این تراکنش</summary>
                <div className="mt-2">
                  <ReverseTransactionForm id={t.id} />
                </div>
              </details>
            )}
          </Card>
        ))}
      </div>
      <Pagination page={q.page} pages={pages} base="/admin/finance/ledger" params={params} />
    </>
  );
}
