import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasRole } from "@/lib/auth/roles";
import { AdminNav } from "@/components/admin/admin-nav";

// Layout only decides whether to show the admin sidebar. Each page and each
// server action does its own role check (layouts do not protect pages).
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!hasRole(user?.role, ["SUPER_ADMIN"])) return children;
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[13rem_1fr]">
      <aside className="md:sticky md:top-24 md:self-start">
        <div className="rounded-2xl border border-border bg-surface p-2 shadow-card">
          <AdminNav />
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
