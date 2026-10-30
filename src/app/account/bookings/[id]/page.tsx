import type { Metadata } from "next";
import { BookingDetailPage } from "@/components/booking/booking-pages";

export const metadata: Metadata = { title: "جزئیات نوبت", robots: { index: false } };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string }> }) {
  const [{ id }, { photo }] = await Promise.all([params, searchParams]);
  return <BookingDetailPage id={id} role="CUSTOMER" base="/account/bookings" photoFailed={photo === "failed"} />;
}
