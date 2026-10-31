import type { Metadata } from "next";
import { BookingDetailPage } from "@/components/booking/booking-pages";

export const metadata: Metadata = { title: "جزئیات نوبت", robots: { index: false } };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string; payment?: string }> }) {
  const [{ id }, { photo, payment }] = await Promise.all([params, searchParams]);
  return <BookingDetailPage id={id} role="CUSTOMER" base="/account/bookings" photoFailed={photo === "failed"} payment={payment} />;
}
