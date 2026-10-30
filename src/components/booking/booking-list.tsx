import Link from "next/link";
import { STATUS_LABELS, FINAL_STATUSES, type BookingStatusName } from "@/lib/booking/state-machine";
import { formatTehranDay, formatTehranTime, tehranDate } from "@/lib/booking/time";
import { formatMoney, type PriceUnitName } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";

export function StatusBadge({ status }: { status: BookingStatusName }) {
  const tone =
    status === "COMPLETED" ? "bg-success-bg text-success" : FINAL_STATUSES.includes(status) ? "bg-surface-2 text-muted" : status === "PENDING_STYLIST_REVIEW" || status === "RESCHEDULE_REQUESTED" || status === "AWAITING_FINAL_CONFIRMATION" ? "bg-danger-bg text-danger" : "bg-surface-2 text-accent-text";
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", tone)} data-testid="booking-status">
      {STATUS_LABELS[status]}
    </span>
  );
}

export function whenLabel(d: Date) {
  return `${formatTehranDay(tehranDate(d))}، ساعت ${formatTehranTime(d)}`;
}

type Row = { id: string; itemName: string; startsAt: Date; status: BookingStatusName; priceRials: bigint; customer: { name: string }; stylist: { name: string } };

/** List of bookings linking to `${base}/${id}`. `show` decides which person to name (the other side). */
export function BookingList({ rows, base, show, unit, empty }: { rows: Row[]; base: string; show: "stylist" | "customer" | "both"; unit: PriceUnitName; empty: string }) {
  if (rows.length === 0) return <Card className="text-sm text-muted" data-testid="booking-empty">{empty}</Card>;
  return (
    <Card className="p-0">
      <ul className="divide-y divide-border" data-testid="booking-list">
        {rows.map((b) => (
          <li key={b.id} data-testid="booking-row">
            <Link href={`${base}/${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-surface-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{b.itemName}</p>
                <p className="text-xs text-muted">
                  {whenLabel(b.startsAt)}
                  {show !== "customer" && ` · مشتری: ${b.customer.name}`}
                  {show !== "stylist" && ` · آرایشگر: ${b.stylist.name}`}
                </p>
              </div>
              <span className="text-sm">{formatMoney(b.priceRials, unit)}</span>
              <StatusBadge status={b.status} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
