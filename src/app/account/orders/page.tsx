import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listOrdersForCustomer } from "@/lib/shop/service";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { OrderStatusBadge, shortId } from "@/components/shop/order-detail";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "سفارش‌های من", robots: { index: false } };

export default async function MyOrdersPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account/orders");
  if (forbidden) return <Forbidden />;
  const [orders, unit] = await Promise.all([listOrdersForCustomer(user.id), getPriceUnit()]);
  return (
    <>
      <AdminPageHeader title="سفارش‌های من" />
      {orders.length === 0 ? (
        <Card className="text-sm text-muted" data-testid="orders-empty">
          هنوز سفارشی ثبت نکرده‌اید.{" "}
          <Link href="/shop" className="text-accent-text underline underline-offset-4">
            فروشگاه
          </Link>
        </Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border" data-testid="order-list">
            {orders.map((o) => (
              <li key={o.id} data-testid="order-row">
                <Link href={`/account/orders/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-surface-2">
                  <span className="flex-1 font-medium" dir="ltr">
                    {shortId(o.id)}
                  </span>
                  <span className="text-xs text-muted">
                    {formatJalaliDateTime(o.createdAt)} · {toPersianDigits(String(o._count.items))} قلم
                  </span>
                  <span className="text-sm">{formatMoney(o.totalRials, unit)}</span>
                  <OrderStatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
