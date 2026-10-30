import type { Metadata } from "next";
import { BookingDetailPage } from "@/components/booking/booking-pages";

export const metadata: Metadata = { title: "جزئیات نوبت", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingDetailPage id={id} role="STYLIST" base="/stylist/bookings" />;
}
