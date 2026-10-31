import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireRolePage } from "@/lib/auth/guard";
import { fullReport, reportQuerySchema } from "@/lib/reports/service";
import { STATUS_LABELS } from "@/lib/booking/state-machine";
import { ORDER_STATUS_LABELS } from "@/lib/shop/order-state";
import { TICKET_STATUS_LABELS } from "@/lib/support/access";
import { getPriceUnit } from "@/lib/catalog/queries";
import { toPersianDigits } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "گزارش‌ها", robots: { index: false } };

const input = "block w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm";
const fa = (v: number) => toPersianDigits(v.toLocaleString("en-US"));
const jalali = (d: Date) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(d);

function Section({ id, title, definition, children }: { id: string; title: string; definition: string; children: ReactNode }) {
  return (
    <Card className="space-y-3" data-testid={`report-${id}`}>
      <div>
        <h2 className="font-bold">{title}</h2>
        <p className="mt-1 text-xs text-muted" data-testid="report-definition">
          {definition}
        </p>
      </div>
      {children}
    </Card>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-xl border border-border p-3" data-testid={testId}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Table({ head, rows, empty = "داده‌ای در این بازه نیست." }: { head: string[]; rows: (string | number)[][]; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[20rem] text-sm">
        <thead>
          <tr className="border-b border-border text-muted">
            {head.map((h) => (
              <th key={h} scope="col" className="px-2 py-1.5 text-start font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border/60 last:border-0">
              {r.map((c, j) => (
                <td key={j} className="px-2 py-1.5 tabular-nums">
                  {typeof c === "number" ? fa(c) : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/reports");
  if (forbidden) return <Forbidden />;
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const q = reportQuerySchema.parse(raw);
  const [r, unit] = await Promise.all([fullReport(q), getPriceUnit()]);
  const money = (v: bigint) => formatMoney(v, unit);
  const params = { from: r.range.from, to: r.range.to };
  const lastDay = new Date(r.range.lt.getTime() - 1);
  return (
    <>
      <AdminPageHeader title="گزارش‌ها" description={`بازه: ${jalali(r.range.gte)} تا ${jalali(lastDay)} (${fa(r.range.days)} روز، به وقت تهران)`}>
        <a href={`/admin/reports/export?${new URLSearchParams(params)}`} className="text-sm text-accent-text underline underline-offset-4" data-testid="report-csv">
          خروجی CSV (همین بازه)
        </a>
      </AdminPageHeader>
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-3 sm:items-end" data-testid="report-range">
        <label className="space-y-1 text-sm">
          <span className="block">از تاریخ (میلادی)</span>
          <input type="date" name="from" defaultValue={r.range.from} className={input} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block">تا تاریخ (میلادی)</span>
          <input type="date" name="to" defaultValue={r.range.to} className={input} />
        </label>
        <Button type="submit" size="sm" variant="secondary">
          اعمال
        </Button>
      </form>
      <p className="mb-4 text-xs text-muted">هر روز از ساعت ۰۰:۰۰ تا ۲۴:۰۰ به وقت تهران حساب می‌شود. حداکثر بازه ۳۶۶ روز است. «فعلی» یعنی وضعیت همین لحظه، مستقل از بازه.</p>

      <div className="space-y-4">
        <Section id="revenue" title="درآمد" definition="ناخالص = جمع پرداخت‌های آنلاین «تأییدشده» که زمان تأییدشان در بازه است. بازپرداخت = جمع تراکنش‌های بازپرداخت دفتر کل در بازه. خالص = ناخالص منهای بازپرداخت. پرداخت‌های دستی (نقدی/کارت در سالن) جدا نشان داده می‌شوند و در ناخالص و خالص نیستند.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={`ناخالص (${fa(r.revenue.verifiedCount)} پرداخت تأییدشده)`} value={money(r.revenue.gross)} testId="rev-gross" />
            <Stat label={`بازپرداخت (${fa(r.revenue.refundCount)} مورد)`} value={money(r.revenue.refunds)} testId="rev-refunds" />
            <Stat label="خالص" value={money(r.revenue.net)} testId="rev-net" />
            <Stat label={`پرداخت دستی — خارج از جمع (${fa(r.revenue.manualCount)})`} value={money(r.revenue.manual)} testId="rev-manual" />
          </div>
        </Section>

        <Section id="bookings" title="رزروها" definition="رزروهایی که زمان نوبتشان (شروع) در بازه است، با وضعیت فعلی‌شان.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="کل" value={fa(r.bookings.total)} testId="bk-total" />
            <Stat label="انجام‌شده" value={fa(r.bookings.outcome.completed)} testId="bk-completed" />
            <Stat label="لغوشده" value={fa(r.bookings.outcome.cancelled)} testId="bk-cancelled" />
            <Stat label="عدم حضور" value={fa(r.bookings.outcome.noShow)} testId="bk-noshow" />
            <Stat label="ردشده" value={fa(r.bookings.outcome.rejected)} />
          </div>
          <h3 className="text-sm font-medium">بر اساس وضعیت</h3>
          <Table head={["وضعیت", "تعداد"]} rows={Object.entries(r.bookings.status).filter(([, v]) => v > 0).map(([k, v]) => [STATUS_LABELS[k as keyof typeof STATUS_LABELS] ?? k, v])} />
          <h3 className="text-sm font-medium">بر اساس آرایشگر</h3>
          <Table head={["آرایشگر", "کل", "انجام‌شده", "لغوشده", "عدم حضور"]} rows={r.bookings.byStylist.map((s) => [s.name, s.total, s.completed, s.cancelled, s.noShow])} />
          <h3 className="text-sm font-medium">بر اساس خدمت / پکیج</h3>
          <Table head={["خدمت", "کل", "انجام‌شده"]} rows={r.bookings.byService.map((s) => [s.name, s.total, s.completed])} />
          <Pagination page={q.page} pages={r.bookings.servicePages} base="/admin/reports" params={params} />
        </Section>

        <Section id="liability" title="بدهی‌ها و تسویه‌های باز (فعلی)" definition="تسویه باز = سهم آرایشگر از رزروهای انجام‌شده که هنوز پرداخت نشده (وضعیت «در انتظار»). موجودی کیف پول‌ها = پولی که سالن به مشتری‌ها/آرایشگرها بدهکار است (از موجودی دفتر کل).">
          <div className="grid gap-2 sm:grid-cols-3">
            <Stat label={`تسویه‌های باز (${fa(r.liability.pendingSettlements.count)})`} value={money(r.liability.pendingSettlements.total)} testId="li-settlements" />
            <Stat label={`کیف پول مشتری‌ها (${fa(r.liability.customerWallets.count)})`} value={money(r.liability.customerWallets.total)} testId="li-customers" />
            <Stat label={`کیف پول آرایشگرها (${fa(r.liability.stylistWallets.count)})`} value={money(r.liability.stylistWallets.total)} />
          </div>
          <Table head={["آرایشگر", "تسویه باز", "مبلغ"]} rows={r.liability.pendingByStylist.map((s) => [s.name, s.count, money(s.total)])} empty="تسویه بازی نیست." />
        </Section>

        <Section id="shop" title="فروشگاه" definition="سفارش‌های ثبت‌شده در بازه با وضعیت فعلی. «فروخته‌شده» = پرداخت‌شده، در حال آماده‌سازی، ارسال‌شده، آماده تحویل یا تحویل‌شده (بدون لغو و بازپرداخت). پرفروش‌ها فقط از سفارش‌های فروخته‌شده.">
          <div className="grid gap-2 sm:grid-cols-3">
            <Stat label="کل سفارش‌ها" value={fa(r.shop.orders)} testId="shop-orders" />
            <Stat label="سفارش فروخته‌شده" value={fa(r.shop.soldOrders)} />
            <Stat label="مبلغ فروخته‌شده" value={money(r.shop.soldTotal)} testId="shop-sold" />
          </div>
          <Table head={["وضعیت", "تعداد", "مبلغ"]} rows={r.shop.byStatus.map((s) => [ORDER_STATUS_LABELS[s.key as keyof typeof ORDER_STATUS_LABELS] ?? s.key, s.count, money(s.total)])} />
          <h3 className="text-sm font-medium">۱۰ محصول پرفروش</h3>
          <Table head={["محصول", "تعداد فروش", "مبلغ"]} rows={r.shop.topProducts.map((p) => [p.name, p.quantity, money(p.total)])} />
        </Section>

        <Section id="tickets" title="تیکت‌ها" definition="بر اساس وضعیت: تیکت‌های ایجادشده در بازه. سن: تیکت‌هایی که الان باز هستند (باز، در انتظار مشتری، در انتظار کارکنان) بر اساس زمان ایجاد.">
          <Table head={["وضعیت", "تعداد"]} rows={r.tickets.byStatus.map((t) => [TICKET_STATUS_LABELS[t.key as keyof typeof TICKET_STATUS_LABELS] ?? t.key, t.count])} />
          <div className="grid gap-2 sm:grid-cols-4" data-testid="ticket-age">
            <Stat label="باز: کمتر از ۱ روز" value={fa(r.tickets.openAge.under1d)} />
            <Stat label="۱ تا ۳ روز" value={fa(r.tickets.openAge.d1to3)} />
            <Stat label="۳ تا ۷ روز" value={fa(r.tickets.openAge.d3to7)} />
            <Stat label="بیش از ۷ روز" value={fa(r.tickets.openAge.over7d)} />
          </div>
        </Section>

        <Section id="registrations" title="ثبت‌نام‌ها" definition={`حساب‌های ساخته‌شده در بازه (شامل حساب‌های بعداً حذف‌شده)، ${r.registrations.weekly ? "هفتگی (بازه بیش از ۹۲ روز)" : "روزانه"} به وقت تهران.`}>
          <div className="grid gap-2 sm:grid-cols-2">
            <Stat label="کل" value={fa(r.registrations.total)} testId="reg-total" />
            <Stat label="مشتری" value={fa(r.registrations.customers)} />
          </div>
          <Table head={[r.registrations.weekly ? "شروع هفته" : "روز", "مشتری", "کارکنان", "کل"]} rows={r.registrations.series.map((b) => [jalali(new Date(`${b.date}T12:00:00Z`)), b.customers, b.staff, b.total])} />
        </Section>
      </div>
    </>
  );
}
