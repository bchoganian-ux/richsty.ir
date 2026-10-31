import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getOrderForViewer } from "@/lib/shop/service";
import { getPriceUnit } from "@/lib/catalog/queries";
import { Forbidden } from "@/components/forbidden";
import { OrderDetail } from "./order-detail";
import { onlinePaymentEnabled } from "@/lib/payments/service";
import { paymentNotice } from "@/components/booking/booking-pages";

/** Order detail for the customer area or the admin area. Not allowed = 404 (no existence leak). */
export async function OrderDetailPage({ id, role, base, payment }: { id: string; role: "CUSTOMER" | "SUPER_ADMIN"; base: string; payment?: string }) {
  const { user, forbidden } = await requireRolePage([role], `${base}/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [data, unit] = await Promise.all([getOrderForViewer(id, { id: user.id, role: user.role }), getPriceUnit()]);
  if (!data) notFound();
  return <OrderDetail data={data} unit={unit} back={base} onlinePayment={onlinePaymentEnabled()} notice={paymentNotice(payment)} />;
}
