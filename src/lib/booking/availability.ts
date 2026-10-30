import { addDays, fromTehran, tehranDate } from "./time";

// Pure slot calculation (no I/O), so every rule is unit-testable.

export type MinuteRange = { startMin: number; endMin: number };
export type TimeRange = { start: Date; end: Date };

export type SlotInput = {
  date: string; // Tehran "YYYY-MM-DD"
  durationMin: number;
  working: MinuteRange[]; // that weekday's working hours
  breaks: MinuteRange[]; // that weekday's recurring breaks
  blocked: TimeRange[]; // time off + existing bookings (UTC)
  stepMin: number;
  now: Date;
  minLeadMinutes: number;
  horizonDays: number;
};

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

/** First and last bookable Tehran dates for `now`. */
export function bookableDateRange(now: Date, horizonDays: number) {
  const first = tehranDate(now);
  return { first, last: addDays(first, horizonDays) };
}

/**
 * Start times (UTC) where a `durationMin` appointment fits fully inside working hours, does not touch a
 * break, time off or another booking, starts at least `minLeadMinutes` from now and within the horizon.
 * Slots are aligned to multiples of `stepMin` from midnight.
 */
export function computeSlots(i: SlotInput): Date[] {
  const { first, last } = bookableDateRange(i.now, i.horizonDays);
  if (i.date < first || i.date > last || i.durationMin <= 0 || i.stepMin <= 0) return [];
  const earliest = i.now.getTime() + i.minLeadMinutes * 60_000;
  const out: Date[] = [];
  for (const w of [...i.working].sort((a, b) => a.startMin - b.startMin)) {
    for (let t = Math.ceil(w.startMin / i.stepMin) * i.stepMin; t + i.durationMin <= w.endMin; t += i.stepMin) {
      const end = t + i.durationMin;
      if (i.breaks.some((b) => overlaps(t, end, b.startMin, b.endMin))) continue;
      const start = fromTehran(i.date, t);
      const stop = fromTehran(i.date, end);
      if (start.getTime() < earliest) continue;
      if (i.blocked.some((b) => overlaps(start.getTime(), stop.getTime(), b.start.getTime(), b.end.getTime()))) continue;
      if (!out.some((d) => d.getTime() === start.getTime())) out.push(start);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

/** Validates a list of daily ranges: inside the day, start < end, no overlaps. Returns an error message or null. */
export function validateRanges(ranges: MinuteRange[]): string | null {
  const sorted = [...ranges].sort((a, b) => a.startMin - b.startMin);
  for (const [k, r] of sorted.entries()) {
    if (!Number.isInteger(r.startMin) || !Number.isInteger(r.endMin) || r.startMin < 0 || r.endMin > 24 * 60) return "ساعت نامعتبر است.";
    if (r.startMin >= r.endMin) return "ساعت پایان باید بعد از ساعت شروع باشد.";
    if (k > 0 && r.startMin < sorted[k - 1].endMin) return "بازه‌های یک روز نباید هم‌پوشانی داشته باشند.";
  }
  return null;
}
