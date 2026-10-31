import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { customerTicketTargets, listTicketCategories } from "@/lib/support/queries";
import { formatTehranDay, tehranDate } from "@/lib/booking/time";
import { formatJalaliDateTime } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { NewTicketForm } from "@/components/support/ticket-forms";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "تیکت جدید", robots: { index: false } };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ related?: string }> }) {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/account/tickets/new");
  if (forbidden) return <Forbidden />;
  const [{ bookings, orders }, categories, { related }] = await Promise.all([customerTicketTargets(user.id), listTicketCategories(true), searchParams]);
  // Only the customer's own bookings/orders are offered (the server checks again on submit).
  const targets = [
    ...bookings.map((b) => ({ value: `booking:${b.id}`, label: `نوبت: ${b.itemName} – ${formatTehranDay(tehranDate(b.startsAt))}` })),
    ...orders.map((o) => ({ value: `order:${o.id}`, label: `سفارش ${o.id.slice(-8).toUpperCase()} – ${formatJalaliDateTime(o.createdAt)}` })),
  ];
  const preselect = related && targets.some((t) => t.value === related) ? related : undefined;
  return (
    <>
      <AdminPageHeader title="تیکت جدید" description="تیکت مربوط به یک نوبت برای آرایشگر همان نوبت و مدیر قابل مشاهده است؛ بقیه موارد را مدیر پاسخ می‌دهد." />
      <Card className="max-w-2xl">
        <NewTicketForm categories={categories.map((c) => ({ id: c.id, name: c.name }))} targets={targets} related={preselect} />
      </Card>
    </>
  );
}
