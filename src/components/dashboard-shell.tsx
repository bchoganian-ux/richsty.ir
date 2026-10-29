import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function DashboardShell({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold" data-testid="dashboard-title">
        {title}
      </h1>
      {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      <div className="mt-8">{children ?? <Card className="text-muted">بخش‌های این داشبورد در فاز سه ساخته می‌شوند.</Card>}</div>
    </div>
  );
}
