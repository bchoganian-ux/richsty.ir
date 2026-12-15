import type { ReactNode } from "react";
import { SideNav } from "./side-nav";

/** Sidebar + content grid shared by the admin, customer and stylist areas. */
export function DashboardLayout({ variant, navLabel, banner, children }: { variant: "admin" | "customer" | "stylist" | "senior" | "salon"; navLabel: string; banner?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[13rem_1fr]">
      <aside className="md:sticky md:top-24 md:self-start">
        <div className="rounded-2xl border border-border bg-surface p-2 shadow-card">
          <SideNav variant={variant} label={navLabel} />
        </div>
      </aside>
      <div className="min-w-0">
        {banner}
        {children}
      </div>
    </div>
  );
}
