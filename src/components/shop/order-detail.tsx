import Link from "next/link";
import type { getOrderForViewer } from "@/lib/shop/service";
import { availableOrderTransitions, ORDER_STATUS_LABELS, type OrderStatusName } from "@/lib/shop/order-state";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney, type PriceUnitName } from "@/lib/money";
import { cn } from "@/lib/cn";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { OrderTransitionButton } from "./shop-forms";
import { PayButton } from "@/components/payments/pay-button";
import { CompleteRefundForm } from "@/components/finance/finance-forms";
import { Alert } from "@/components/ui/alert";

type Data = NonNullable<Awaited<ReturnType<typeof getOrderForViewer>>>;
const DANGER = new Set(["CANCELLED", "REFUND_PENDING"]);

export function OrderStatusBadge({ status }: { status: OrderStatusName }) {
  const tone = status === "DELIVERED" ? "bg-success-bg text-success" : ["CANCELLED", "REFUNDED"].includes(status) ? "bg-surface-2 text-muted" : status === "PENDING_PAYMENT" || status === "REFUND_PENDING" ? "bg-danger-bg text-danger" : "bg-surface-2 text-accent-text";
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", tone)} data-testid="order-status">
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

export const shortId = (id: string) => id.slice(-8).toUpperCase();

/** Order page for its customer and for admins. Buttons come from the order transition table. */
export function OrderDetail({ data, unit, back, onlinePayment, notice }: { data: Data; unit: PriceUnitName; back: string; onlinePayment: boolean; notice?: string }) {
  const { order: o, party } = data;
  const actions = availableOrderTransitions(o.status, party, o.fulfillment);
  return (
    <>
      <AdminPageHeader title={`سفارش ${shortId(o.id)}`} description={formatJalaliDateTime(o.createdAt)}>
        <Link href={back} className="text-sm text-accent-text underline underline-offset-4">
          بازگشت به فهرست
        </Link>
      </AdminPageHeader>
      {notice && (
        <div className="mb-4">
          <Alert>{notice}</Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3" data-testid="order-detail">
          <OrderStatusBadge status={o.status} />
          <ul className="divide-y divide-border text-sm" data-testid="order-items">
            {o.items.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {i.name} × {toPersianDigits(String(i.quantity))}
                </span>
                <span>{formatMoney(i.lineTotalRials, unit)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-border pt-3 font-bold">
            <span>جمع کل</span>
            <span data-testid="order-total">{formatMoney(o.totalRials, unit)}</span>
          </p>
          <dl className="space-y-1 text-sm text-muted">
            <div>روش تحویل: {o.fulfillment === "PICKUP" ? "تحویل حضوری در سالن" : "ارسال به آدرس"}</div>
            {o.address && <div className="whitespace-pre-line">آدرس: {o.address}</div>}
            <div>
              تماس: <span dir="ltr">{toPersianDigits(o.contactPhone)}</span>
            </div>
            {party === "ADMIN" && <div>مشتری: {o.customer.name}</div>}
            {o.customerNote && <div className="whitespace-pre-line">توضیح مشتری: {o.customerNote}</div>}
          </dl>
        </Card>
        <Card className="space-y-4" data-testid="order-actions">
          <h2 className="font-bold">اقدام‌ها</h2>
          {actions.length === 0 ? (
            <p className="text-sm text-muted">{party === "CUSTOMER" && o.status === "PENDING_PAYMENT" ? "" : "اقدامی برای شما در این مرحله وجود ندارد."}</p>
          ) : (
            <div className="flex flex-wrap gap-4">
              {actions.map((t) => (
                <OrderTransitionButton key={t.to} id={o.id} to={t.to} label={t.label} reason={t.reasonRequired ? "required" : party === "ADMIN" ? "optional" : "none"} danger={DANGER.has(t.to)} />
              ))}
            </div>
          )}
          {party === "CUSTOMER" && (
            <Link href={`/account/tickets/new?related=order:${o.id}`} className="inline-block text-sm text-accent-text underline underline-offset-4">
              ثبت تیکت درباره این سفارش
            </Link>
          )}
          {o.status === "PENDING_PAYMENT" && party === "CUSTOMER" && <PayButton purpose="ORDER" id={o.id} enabled={onlinePayment} />}
          {o.status === "REFUND_PENDING" && party === "ADMIN" && <CompleteRefundForm kind="order" id={o.id} />}
        </Card>
      </div>
      <Card className="mt-6 space-y-3">
        <h2 className="font-bold">پیگیری سفارش</h2>
        <ol className="space-y-2 border-s border-border ps-4 text-sm" data-testid="order-timeline">
          {o.history.map((h) => (
            <li key={h.id}>
              <span className="font-medium">{ORDER_STATUS_LABELS[h.toStatus]}</span>
              <span className="text-muted"> · {formatJalaliDateTime(h.createdAt)}</span>
              {h.reason && <p className="text-xs text-muted">{h.reason}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
