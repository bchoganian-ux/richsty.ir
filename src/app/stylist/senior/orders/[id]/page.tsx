import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSeniorStylistPage } from "@/lib/auth/guard";
import { seniorOrderDetail } from "@/lib/senior/queries";
import { ORDER_STATUS_LABELS, type OrderStatusName } from "@/lib/shop/order-state";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { AdminPageHeader } from "@/components/admin/page-header";
import { OrderStatusBadge, shortId } from "@/components/shop/order-detail";
import { History, ReadOnlyNote, Row, SeniorTabs } from "@/components/senior/senior-ui";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "جزئیات سفارش", robots: { index: false } };

export default async function SeniorOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSeniorStylistPage(`/stylist/senior/orders/${encodeURIComponent(id)}`);
  const [o, unit] = await Promise.all([id.length <= 40 ? seniorOrderDetail(id) : null, getPriceUnit()]);
  if (!o) notFound();
  return (
    <>
      <AdminPageHeader title={`سفارش ${shortId(o.id)}`} description={formatJalaliDateTime(o.createdAt)} />
      <SeniorTabs active="orders" />
      <ReadOnlyNote />
      <div className="space-y-4" data-testid="senior-order">
        <Card>
          <dl className="divide-y divide-border text-sm">
            <Row label="وضعیت"><OrderStatusBadge status={o.status} /></Row>
            <Row label="مشتری">{o.customer.name}</Row>
            <Row label="نحوه تحویل">{o.fulfillment === "PICKUP" ? "حضوری در سالن" : "ارسال"}</Row>
            <Row label="جمع">{formatMoney(o.totalRials, unit)}</Row>
          </dl>
        </Card>
        <Card className="space-y-2">
          <h2 className="font-bold">اقلام</h2>
          <ul className="divide-y divide-border text-sm">
            {o.items.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{i.name} × {toPersianDigits(String(i.quantity))}</span>
                <span>{formatMoney(i.lineTotalRials, unit)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <History rows={o.history} label={(x) => ORDER_STATUS_LABELS[x as OrderStatusName] ?? x} />
        <Link href="/stylist/senior/orders" className="text-sm text-accent-text underline underline-offset-4">بازگشت به فهرست</Link>
      </div>
    </>
  );
}
