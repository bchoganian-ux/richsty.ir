import Link from "next/link";
import type { ReactNode } from "react";
import { formatJalaliDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";

/** Sub-navigation inside the senior stylist area (read-only views). */
export function SeniorTabs({ active }: { active: "home" | "bookings" | "schedules" | "orders" | "finance" | "applications" }) {
  const tabs = [
    { key: "home", href: "/stylist/senior", label: "نمای سالن" },
    { key: "bookings", href: "/stylist/senior/bookings", label: "رزرو همه آرایشگرها" },
    { key: "schedules", href: "/stylist/senior/schedules", label: "حضور و عدم حضور" },
    { key: "orders", href: "/stylist/senior/orders", label: "سفارش‌ها" },
    { key: "finance", href: "/stylist/senior/finance", label: "حسابداری" },
    { key: "applications", href: "/stylist/senior/applications", label: "درخواست‌های همکاری" },
  ] as const;
  return (
    <nav aria-label="بخش‌های آرایشگر ارشد" className="mb-4 flex flex-wrap gap-2" data-testid="senior-tabs">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={t.key === active ? "rounded-xl border border-accent bg-accent px-3 py-1.5 text-sm text-accent-fg" : "rounded-xl border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2"}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function ReadOnlyNote() {
  return <p className="mb-4 text-xs text-muted" data-testid="senior-readonly">فقط مشاهده. تغییرات (تأیید، لغو، بازپرداخت، تسویه) را مدیر سالن انجام می‌دهد. درخواست‌های همکاری را خودتان تأیید یا رد می‌کنید.</p>;
}

export function History({ rows, label }: { rows: { id: string; toStatus: string; reason: string | null; createdAt: Date; actor: { name: string } | null }[]; label: (s: string) => string }) {
  return (
    <Card className="space-y-2">
      <h2 className="font-bold">تاریخچه</h2>
      <ol className="space-y-1 text-sm" data-testid="senior-history">
        {rows.map((h) => (
          <li key={h.id}>
            {formatJalaliDateTime(h.createdAt)} · {label(h.toStatus)}
            {h.actor && <span className="text-muted"> · {h.actor.name}</span>}
            {h.reason && <span className="text-muted"> · {h.reason}</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-2 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end">{children}</dd>
    </div>
  );
}
