import type { Metadata } from "next";
import { OrderDetailPage } from "@/components/shop/order-pages";

export const metadata: Metadata = { title: "جزئیات سفارش", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetailPage id={id} role="SUPER_ADMIN" base="/admin/orders" />;
}
