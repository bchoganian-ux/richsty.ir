import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listTicketsForStylist } from "@/lib/support/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { TicketList } from "@/components/support/ticket-ui";

export const metadata: Metadata = { title: "تیکت‌ها", robots: { index: false } };

export default async function StylistTicketsPage() {
  const { user, forbidden } = await requireRolePage(["STYLIST"], "/stylist/tickets");
  if (forbidden) return <Forbidden />;
  const rows = await listTicketsForStylist(user.id);
  return (
    <>
      <AdminPageHeader title="تیکت‌ها" description="فقط تیکت‌های مربوط به نوبت‌هایی که الان به شما سپرده شده‌اند." />
      <TicketList rows={rows} base="/stylist/tickets" showCustomer empty="تیکتی برای نوبت‌های شما ثبت نشده است." />
    </>
  );
}
