"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BadgeCheck,
  Images,
  Newspaper,
  Bell,
  LifeBuoy,
  Landmark,
  Wallet,
  CalendarCheck,
  CalendarClock,
  Package as PackageIcon,
  Scissors,
  ShoppingBag,
  SlidersHorizontal,
  Tags,
  Store,
  FileText,
  House,
  Inbox,
  LayoutDashboard,
  ListTree,
  ScrollText,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  Building2,
  CreditCard,
  Percent,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: LucideIcon; group?: string };

// Icons are components, so the lists live here (client side) and pages pick one by name.
const NAVS: Record<"admin" | "customer" | "stylist" | "senior" | "salon", Item[]> = {
  admin: [
    { href: "/admin", label: "داشبورد", icon: LayoutDashboard },
    { href: "/admin/salons", label: "سالن‌ها و آرایشگاه‌ها", icon: Building2, group: "پلتفرم مشهد" },
    { href: "/admin/monetization", label: "پلن‌ها و درآمدزایی", icon: CreditCard },
    { href: "/admin/reports", label: "گزارش‌ها", icon: BarChart3 },
    { href: "/admin/tickets", label: "تیکت‌ها", icon: LifeBuoy, group: "پشتیبانی" },
    { href: "/admin/bookings", label: "رزروها", icon: CalendarCheck, group: "رزرو و فروش" },
    { href: "/admin/orders", label: "سفارش‌ها", icon: ShoppingBag },
    { href: "/admin/schedules", label: "برنامه آرایشگرها", icon: CalendarClock },
    { href: "/admin/booking-settings", label: "تنظیمات رزرو", icon: SlidersHorizontal },
    { href: "/admin/finance", label: "نمای مالی", icon: Landmark, group: "امور مالی" },
    { href: "/admin/finance/ledger", label: "دفتر کل", icon: ScrollText },
    { href: "/admin/finance/payments", label: "پرداخت‌های آنلاین", icon: Wallet },
    { href: "/admin/finance/settlements", label: "تسویه آرایشگرها", icon: Users },
    { href: "/admin/finance/refunds", label: "بازپرداخت‌ها", icon: Wallet },
    { href: "/admin/finance/adjustments", label: "اصلاحیه‌ها", icon: SlidersHorizontal },
    { href: "/admin/finance/settings", label: "تنظیمات مالی", icon: Settings },
    { href: "/admin/catalog/categories", label: "دسته خدمات", icon: Tags, group: "خدمات و فروشگاه" },
    { href: "/admin/catalog/services", label: "خدمات", icon: Scissors },
    { href: "/admin/catalog/packages", label: "پکیج‌ها", icon: PackageIcon },
    { href: "/admin/shop/categories", label: "دسته محصولات", icon: Tags },
    { href: "/admin/shop/products", label: "محصولات", icon: Store },
    { href: "/admin/users", label: "کاربران", icon: Users, group: "کاربران" },
    { href: "/admin/audit", label: "گزارش رویدادها", icon: ScrollText },
    { href: "/admin/system", label: "وضعیت سیستم", icon: Activity },
    { href: "/admin/portfolio", label: "نمونه‌کارها", icon: Images, group: "سایت" },
    { href: "/admin/blog", label: "وبلاگ", icon: Newspaper },
    { href: "/admin/settings", label: "تنظیمات سایت", icon: Settings },
    { href: "/admin/menus", label: "منوها", icon: ListTree },
    { href: "/admin/home", label: "صفحه اصلی", icon: House },
    { href: "/admin/pages", label: "صفحه‌ها", icon: FileText },
    { href: "/admin/team", label: "تیم", icon: Users },
    { href: "/admin/badges", label: "نمادهای اعتماد", icon: BadgeCheck },
    { href: "/admin/messages", label: "پیام‌های تماس", icon: Inbox },
    { href: "/admin/applications", label: "درخواست‌های همکاری", icon: Users },
    { href: "/notifications", label: "اعلان‌ها", icon: Bell, group: "حساب من" },
    { href: "/admin/profile", label: "پروفایل من", icon: UserRound },
    { href: "/admin/security", label: "امنیت", icon: ShieldCheck },
  ],
  customer: [
    { href: "/account", label: "نمای کلی", icon: LayoutDashboard },
    { href: "/book", label: "رزرو نوبت", icon: CalendarCheck },
    { href: "/account/bookings", label: "نوبت‌های من", icon: CalendarClock },
    { href: "/cart", label: "سبد خرید", icon: ShoppingBag },
    { href: "/account/orders", label: "سفارش‌های من", icon: Store },
    { href: "/account/wallet", label: "کیف پول", icon: Wallet },
    { href: "/account/tickets", label: "پشتیبانی", icon: LifeBuoy },
    { href: "/notifications", label: "اعلان‌ها", icon: Bell },
    { href: "/account/profile", label: "پروفایل", icon: UserRound },
    { href: "/account/security", label: "امنیت", icon: ShieldCheck },
  ],
  stylist: [
    { href: "/stylist", label: "نمای کلی", icon: LayoutDashboard },
    { href: "/stylist/bookings", label: "نوبت‌های من", icon: CalendarCheck },
    { href: "/stylist/schedule", label: "برنامه کاری", icon: CalendarClock },
    { href: "/stylist/wallet", label: "کیف پول و تسویه", icon: Wallet },
    { href: "/stylist/tickets", label: "تیکت‌ها", icon: LifeBuoy },
    { href: "/notifications", label: "اعلان‌ها", icon: Bell },
    { href: "/stylist/profile", label: "پروفایل", icon: UserRound },
    { href: "/stylist/security", label: "امنیت", icon: ShieldCheck },
  ],
  senior: [
    { href: "/stylist", label: "نمای کلی", icon: LayoutDashboard },
    { href: "/stylist/bookings", label: "رزرو تایم‌های من", icon: CalendarCheck },
    { href: "/stylist/schedule", label: "برنامه کاری", icon: CalendarClock },
    { href: "/stylist/wallet", label: "کیف پول و تسویه", icon: Wallet },
    { href: "/stylist/tickets", label: "تیکت‌ها", icon: LifeBuoy },
    { href: "/stylist/senior", label: "نمای سالن", icon: Landmark, group: "آرایشگر ارشد" },
    { href: "/stylist/senior/bookings", label: "رزرو همه آرایشگرها", icon: CalendarCheck },
    { href: "/stylist/senior/schedules", label: "حضور و عدم حضور", icon: CalendarClock },
    { href: "/stylist/senior/orders", label: "سفارش‌ها", icon: ShoppingBag },
    { href: "/stylist/senior/finance", label: "حسابداری", icon: Wallet },
    { href: "/stylist/senior/applications", label: "درخواست‌های همکاری", icon: Users },
    { href: "/notifications", label: "اعلان‌ها", icon: Bell },
    { href: "/stylist/profile", label: "پروفایل", icon: UserRound },
    { href: "/stylist/security", label: "امنیت", icon: ShieldCheck },
  ],
  salon: [
    { href: "/salon", label: "داشبورد سالن", icon: LayoutDashboard },
    { href: "/salon/stylists", label: "آرایشگران و درصدها", icon: Users, group: "مدیریت سالن" },
    { href: "/salon/services", label: "خدمات سالن", icon: Scissors },
    { href: "/salon/bookings", label: "نوبت‌های سالن", icon: CalendarCheck },
    { href: "/salon/subscription", label: "اشتراک و پلن‌ها", icon: CreditCard, group: "مالی و تنظیمات" },
    { href: "/salon/settings", label: "تنظیمات سالن", icon: Settings },
    { href: "/notifications", label: "اعلان‌ها", icon: Bell, group: "حساب من" },
  ],
};

export function SideNav({ variant, label }: { variant: keyof typeof NAVS; label: string }) {
  const path = usePathname();
  const items = NAVS[variant];
  const root = items[0].href;
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 md:flex-col" data-testid={variant === "admin" ? "admin-nav" : "dashboard-nav"}>
      {items.map(({ href, label: text, icon: Icon, group }) => {
        const active = href === root || href === "/stylist/senior" ? path === href : path === href || path.startsWith(`${href}/`);
        return [
          group && (
            <p key={`g-${group}`} className="w-full px-3 pt-3 pb-1 text-xs font-medium text-muted">
              {group}
            </p>
          ),
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-sm", active ? "bg-accent text-accent-fg font-medium" : "text-muted hover:bg-surface-2 hover:text-text")}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {text}
          </Link>,
        ];
      })}
    </nav>
  );
}
