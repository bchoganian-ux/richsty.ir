"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { toPersianDigits } from "@/lib/format";

/** Header bell. Server-rendered count, refreshed on navigation and every 60 s (no websockets). */
export function NotificationBell({ initial }: { initial: number }) {
  const [count, setCount] = useState(initial);
  const path = usePathname();
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/notifications/count", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { unread?: number } | null) => {
          if (alive && d && typeof d.unread === "number") setCount(d.unread);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [path]);
  const label = count > 0 ? `اعلان‌ها (${toPersianDigits(String(count))} خوانده‌نشده)` : "اعلان‌ها";
  return (
    <Link href="/notifications" aria-label={label} title={label} className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text" data-testid="notification-bell">
      <Bell className="h-4 w-4" aria-hidden />
      {count > 0 && (
        <span className="absolute -top-0.5 -end-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 text-white" data-testid="notification-count">
          {toPersianDigits(count > 99 ? "99+" : String(count))}
        </span>
      )}
    </Link>
  );
}
