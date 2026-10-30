import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

/** Dashboard shortcut with a real number (never sample data). */
export function LinkCard({ href, icon: Icon, title, text, testId }: { href: string; icon: LucideIcon; title: string; text: string; testId?: string }) {
  return (
    <Link href={href} className="group block" data-testid={testId}>
      <Card className="flex h-full gap-4 p-5 transition-colors group-hover:border-accent">
        <Icon className="h-6 w-6 shrink-0 text-accent-text" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-bold">{title}</h2>
          <p className="mt-1 text-sm text-muted">{text}</p>
        </div>
      </Card>
    </Link>
  );
}
