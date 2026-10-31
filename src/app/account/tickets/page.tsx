import type { Metadata } from "next";
import { LifeBuoy } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { listTicketsForCustomer } from "@/lib/support/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { TicketList } from "@/components/support/ticket-ui";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "پشتیبانی", robots: { index: false } };

export default async function MyTicketsPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account/tickets");
  if (forbidden) return <Forbidden />;
  const rows = await listTicketsForCustomer(user.id);
  return (
    <>
      <AdminPageHeader title="تیکت‌های پشتیبانی">
        <ButtonLink href="/account/tickets/new" size="sm">
          <LifeBuoy className="h-4 w-4" aria-hidden />
          تیکت جدید
        </ButtonLink>
      </AdminPageHeader>
      <TicketList rows={rows} base="/account/tickets" empty="هنوز تیکتی ثبت نکرده‌اید." />
    </>
  );
}
