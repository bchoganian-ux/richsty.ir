import type { Metadata } from "next";
import { TicketDetailPage } from "@/components/support/ticket-ui";

export const metadata: Metadata = { title: "تیکت", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketDetailPage id={id} role="SUPER_ADMIN" base="/admin/tickets" />;
}
