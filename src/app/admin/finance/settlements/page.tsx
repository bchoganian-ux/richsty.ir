import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listSettlements } from "@/lib/finance/queries";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { MarkSettlementPaidForm } from "@/components/finance/finance-forms";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "تسویه آرایشگرها", robots: { index: false } };

export default async function SettlementsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/finance/settlements");
  if (forbidden) return <Forbidden />;
  const { status } = await searchParams;
  const st = status === "PENDING" || status === "PAID" ? status : undefined;
  const [rows, unit] = await Promise.all([listSettlements(st), getPriceUnit()]);
  const tab = (s: string | undefined, label: string) => (
    <Link href={s ? `/admin/finance/settlements?status=${s}` : "/admin/finance/settlements"} aria-current={st === s ? "page" : undefined} className={st === s ? "font-bold text-accent-text" : "text-muted"}>
      {label}
    </Link>
  );
  return (
    <>
      <AdminPageHeader title="تسویه آرایشگرها" description="سهم آرایشگر بعد از انجام و پرداخت هر نوبت، طبق درصد کمیسیون تنظیم‌شده، یک بار ثبت می‌شود." />
      <nav className="mb-4 flex gap-4 text-sm">
        {tab(undefined, "همه")}
        {tab("PENDING", "پرداخت‌نشده")}
        {tab("PAID", "پرداخت‌شده")}
      </nav>
      {rows.length === 0 ? (
        <Card className="text-sm text-muted" data-testid="settlements-empty">
          تسویه‌ای پیدا نشد.
        </Card>
      ) : (
        <div className="space-y-3" data-testid="admin-settlement-list">
          {rows.map((s) => (
            <Card key={s.id} className="space-y-2 p-4" data-testid="settlement-row">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <Link href={`/admin/bookings/${s.bookingId}`} className="font-medium hover:text-accent-text">
                  {s.stylist.name} · {s.booking.itemName}
                </Link>
                <span className="text-xs text-muted">{formatJalaliDateTime(s.createdAt)}</span>
              </div>
              <p className="text-sm">
                مبلغ {formatMoney(s.grossRials, unit)} − سهم سالن ({toPersianDigits(String(s.salonCommissionPercent))}٪) {formatMoney(s.commissionRials, unit)} = <strong>{formatMoney(s.netRials, unit)}</strong>
              </p>
              {s.status === "PAID" ? (
                <p className="text-xs text-success">پرداخت‌شده {s.paidAt && formatJalaliDateTime(s.paidAt)} · {s.payoutReference}</p>
              ) : (
                <MarkSettlementPaidForm id={s.id} />
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
