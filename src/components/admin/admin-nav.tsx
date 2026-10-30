"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, FileText, House, Inbox, LayoutDashboard, ListTree, Settings, Users } from "lucide-react";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/admin", label: "داشبورد", icon: LayoutDashboard },
  { href: "/admin/settings", label: "تنظیمات سایت", icon: Settings },
  { href: "/admin/menus", label: "منوها", icon: ListTree },
  { href: "/admin/home", label: "صفحه اصلی", icon: House },
  { href: "/admin/pages", label: "صفحه‌ها", icon: FileText },
  { href: "/admin/team", label: "تیم", icon: Users },
  { href: "/admin/badges", label: "نمادهای اعتماد", icon: BadgeCheck },
  { href: "/admin/messages", label: "پیام‌های تماس", icon: Inbox },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="منوی پنل مدیریت" className="flex flex-wrap gap-1 md:flex-col" data-testid="admin-nav">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-xl px-3 py-2 text-sm",
              active ? "bg-accent text-accent-fg font-medium" : "text-muted hover:bg-surface-2 hover:text-text",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
