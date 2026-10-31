import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { requireRolePage } from "@/lib/auth/guard";
import { listPayments } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { PAYMENT_STATUS_LABELS } from "@/components/finance/finance-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "پرداخت‌های آنلاین", robots: { index: false } };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/payments");
  if (forbidden) return <Forbidden />;
  const sp = await searchParams;
  const page = z.coerce.number().int().min(1).catch(1).parse(sp.page);
  const [{ rows, total, pages }, unit] = await Promise.all([listPayments(sp.status, page), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="پرداخت‌های آنلاین" description={`${toPersianDigits(String(total))} پرداخت. موفقیت فقط با تأیید سمت سرور از درگاه ثبت می‌شود.`} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={sp.status ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
            <option value="">همه</option>
            {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card className="text-sm text-muted">پرداختی ثبت نشده است.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border text-sm" data-testid="admin-payment-list">
            {rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
                <Link href={p.purpose === "ORDER" ? `/admin/orders/${p.orderId}` : `/admin/bookings/${p.bookingId}`} className="flex-1 font-medium hover:text-accent-text">
                  {p.purpose === "ORDER" ? "سفارش" : "رزرو"} · {p.customer.name}
                </Link>
                <span className="text-xs text-muted">
                  {p.provider} · {formatJalaliDateTime(p.createdAt)}
                  {p.refId && ` · ${p.refId}`}
                  {p.failureReason && ` · ${p.failureReason}`}
                </span>
                <span>{formatMoney(p.amountRials, unit)}</span>
                <span className="text-xs">{PAYMENT_STATUS_LABELS[p.status]}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination page={page} pages={pages} base="/admin/finance/payments" params={{ status: sp.status }} />
    </>
  );
}
