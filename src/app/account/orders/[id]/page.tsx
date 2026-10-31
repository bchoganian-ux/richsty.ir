import type { Metadata } from "next";
import { OrderDetailPage } from "@/components/shop/order-pages";

export const metadata: Metadata = { title: "جزئیات سفارش", robots: { index: false } };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ payment?: string }> }) {
  const [{ id }, { payment }] = await Promise.all([params, searchParams]);
  return <OrderDetailPage id={id} role="CUSTOMER" base="/account/orders" payment={payment} />;
}
