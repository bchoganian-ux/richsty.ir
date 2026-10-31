import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guard";
import { listNotifications } from "@/lib/notifications/service";
import { markAllReadAction, openNotificationAction } from "@/lib/support/actions";
import { formatJalaliDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { PageShell } from "@/components/content/page-shell";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "اعلان‌ها", robots: { index: false } };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireUser("/notifications");
  const page = z.coerce.number().int().min(1).max(10000).catch(1).parse((await searchParams).page);
  const { rows, pages } = await listNotifications(user.id, page);
  const unread = rows.some((n) => !n.readAt);
  return (
    <PageShell title="اعلان‌ها">
      <div className="space-y-4">
        {unread && (
          <form action={markAllReadAction} className="flex justify-end">
            <Button type="submit" size="sm" variant="secondary">
              علامت همه به‌عنوان خوانده‌شده
            </Button>
          </form>
        )}
        {rows.length === 0 ? (
          <Card className="text-sm text-muted" data-testid="notifications-empty">
            اعلانی ندارید.
          </Card>
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-border" data-testid="notification-list">
              {rows.map((n) => (
                <li key={n.id} className={cn("flex flex-wrap items-start gap-3 p-4", !n.readAt && "bg-surface-2")} data-testid="notification-row" data-unread={n.readAt ? undefined : "1"}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{n.title}</p>
                    <p className="text-sm text-muted">{n.body}</p>
                    <p className="mt-1 text-xs text-muted">{formatJalaliDateTime(n.createdAt)}</p>
                  </div>
                  <form action={openNotificationAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <Button type="submit" size="sm" variant={n.readAt ? "ghost" : "secondary"}>
                      {n.link ? "مشاهده" : "خوانده شد"}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Pagination page={page} pages={pages} base="/notifications" params={{}} />
      </div>
    </PageShell>
  );
}
