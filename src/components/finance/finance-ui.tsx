import { formatJalaliDateTime } from "@/lib/format";
import { formatMoney, type PriceUnitName } from "@/lib/money";
import { LEDGER_TYPE_LABELS, WALLET_LABELS } from "@/lib/finance/queries";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";

/** Signed amount: + green, - red, Persian digits. */
export function Amount({ value, unit, className }: { value: bigint; unit: PriceUnitName; className?: string }) {
  return (
    <span dir="ltr" className={cn(value < 0n ? "text-danger" : value > 0n ? "text-success" : "", className)} data-testid="amount">
      {value > 0n ? "+" : ""}
      {formatMoney(value, unit)}
    </span>
  );
}

export function BalanceCard({ label, value, unit, note }: { label: string; value: bigint; unit: PriceUnitName; note?: string }) {
  return (
    <Card className="space-y-1" data-testid="wallet-balance">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-3xl font-black" data-testid="balance-value">
        {formatMoney(value, unit)}
      </p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </Card>
  );
}

type Entry = { id: string; amount: bigint; createdAt: Date; transaction: { type: keyof typeof LEDGER_TYPE_LABELS; description: string } };

/** A user's own wallet entries. */
export function EntryList({ entries, unit, empty }: { entries: Entry[]; unit: PriceUnitName; empty: string }) {
  if (entries.length === 0) return <Card className="text-sm text-muted" data-testid="entries-empty">{empty}</Card>;
  return (
    <Card className="p-0">
      <ul className="divide-y divide-border text-sm" data-testid="entry-list">
        {entries.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3" data-testid="entry-row">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{LEDGER_TYPE_LABELS[e.transaction.type]}</span>
              <span className="block text-xs text-muted">{e.transaction.description}</span>
            </span>
            <span className="text-xs text-muted">{formatJalaliDateTime(e.createdAt)}</span>
            <Amount value={e.amount} unit={unit} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export const walletLabel = (type: string) => WALLET_LABELS[type] ?? type;

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  INITIATED: "ایجادشده",
  PENDING: "در انتظار پرداخت در درگاه",
  VERIFIED: "تأییدشده",
  FAILED: "ناموفق",
  CANCELLED: "لغوشده",
};
