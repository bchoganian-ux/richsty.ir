import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { requireRolePage } from "@/lib/auth/guard";
import { listOrdersForAdmin } from "@/lib/shop/service";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/lib/shop/order-state";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { OrderStatusBadge, shortId } from "@/components/shop/order-detail";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "سفارش‌ها", robots: { index: false } };

const querySchema = z.object({ status: z.enum(ORDER_STATUSES).optional().catch(undefined), page: z.coerce.number().int().min(1).max(10000).catch(1) });

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/orders");
  if (forbidden) return <Forbidden />;
  const raw = await searchParams;
  const q = querySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const [{ rows, total, pages }, unit] = await Promise.all([listOrdersForAdmin(q), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="سفارش‌های فروشگاه" description={`${toPersianDigits(String(total))} سفارش. پرداخت فعلاً به‌صورت دستی ثبت می‌شود.`} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <label className="space-y-1 text-sm">
          <span className="block">وضعیت</span>
          <select name="status" defaultValue={q.status ?? ""} className="h-10 rounded-xl border border-border bg-surface px-2 text-sm">
            <option value="">همه</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card className="text-sm text-muted">سفارشی پیدا نشد.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border" data-testid="admin-order-list">
            {rows.map((o) => (
              <li key={o.id} data-testid="order-row">
                <Link href={`/admin/orders/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-surface-2">
                  <span className="font-medium" dir="ltr">
                    {shortId(o.id)}
                  </span>
                  <span className="flex-1 text-xs text-muted">
                    {o.customer.name} · {formatJalaliDateTime(o.createdAt)} · {o.fulfillment === "PICKUP" ? "حضوری" : "ارسالی"}
                  </span>
                  <span className="text-sm">{formatMoney(o.totalRials, unit)}</span>
                  <OrderStatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination page={q.page} pages={pages} base="/admin/orders" params={{ status: q.status }} />
    </>
  );
}
