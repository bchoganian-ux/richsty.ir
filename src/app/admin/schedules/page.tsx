import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listStylistsForAdmin } from "@/lib/booking/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ScheduleEditor } from "@/components/booking/schedule-page";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "برنامه آرایشگرها", robots: { index: false } };

export default async function AdminSchedulesPage({ searchParams }: { searchParams: Promise<{ stylist?: string }> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/schedules");
  if (forbidden) return <Forbidden />;
  const stylists = await listStylistsForAdmin();
  const { stylist } = await searchParams;
  const selected = stylists.find((s) => s.id === stylist);
  return (
    <>
      <AdminPageHeader title="برنامه آرایشگرها" description="ساعات کاری، استراحت و زمان‌های عدم حضور هر آرایشگر." />
      {stylists.length === 0 ? (
        <Card className="text-sm text-muted">هنوز حساب آرایشگری وجود ندارد.</Card>
      ) : (
        <ul className="mb-6 flex flex-wrap gap-2" data-testid="stylist-picker">
          {stylists.map((s) => (
            <li key={s.id}>
              <Link
                href={`/admin/schedules?stylist=${s.id}`}
                aria-current={s.id === selected?.id ? "true" : undefined}
                className={s.id === selected?.id ? "inline-block rounded-xl border border-accent bg-accent px-3 py-1.5 text-sm text-accent-fg" : "inline-block rounded-xl border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2"}
              >
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {selected && <ScheduleEditor stylistId={selected.id} />}
    </>
  );
}
