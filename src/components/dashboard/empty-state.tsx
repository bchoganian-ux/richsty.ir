import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

/** Placeholder for a dashboard section that a later phase will build. Never shows sample data. */
export function EmptyState({ icon: Icon, title, text, phase }: { icon: LucideIcon; title: string; text: string; phase: string }) {
  return (
    <Card className="flex gap-4 p-5" data-testid="empty-state">
      <Icon className="h-6 w-6 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0">
        <h2 className="font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{text}</p>
        <p className="mt-2 inline-block rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">{phase}</p>
      </div>
    </Card>
  );
}
