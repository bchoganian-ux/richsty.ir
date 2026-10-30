import Link from "next/link";
import { formatTehranDay } from "@/lib/booking/time";
import { cn } from "@/lib/cn";

/** Horizontal list of bookable dates as links (no JavaScript needed). */
export function DateLinks({ dates, selected, href }: { dates: string[]; selected?: string; href: (date: string) => string }) {
  return (
    <nav aria-label="انتخاب روز" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" data-testid="date-list">
      {dates.map((d) => (
        <Link
          key={d}
          href={href(d)}
          aria-current={d === selected ? "date" : undefined}
          className={cn("shrink-0 rounded-xl border px-3 py-2 text-sm whitespace-nowrap", d === selected ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2")}
          data-date={d}
        >
          {formatTehranDay(d)}
        </Link>
      ))}
    </nav>
  );
}
