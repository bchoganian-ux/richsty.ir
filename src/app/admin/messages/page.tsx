import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listContactMessagesForAdmin } from "@/lib/cms/content-queries";
import { setMessageHandledAction } from "@/lib/cms/content-actions";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "پیام‌های تماس", robots: { index: false } };

export default async function AdminMessagesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/messages");
  if (forbidden) return <Forbidden />;
  const messages = await listContactMessagesForAdmin();
  const open = messages.filter((m) => !m.handled).length;
  return (
    <>
      <AdminPageHeader title="پیام‌های تماس" description={`پیام‌های فرم «تماس با ما». ${toPersianDigits(String(open))} پیام بررسی‌نشده.`} />
      <div className="space-y-3" data-testid="message-list">
        {messages.length === 0 && <Card className="text-sm text-muted">هنوز پیامی نرسیده است.</Card>}
        {messages.map((m) => (
          <Card key={m.id} className="space-y-3 p-4" data-testid="message-row">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-medium">{m.name}</span>
              <a href={`tel:${m.phone}`} dir="ltr" className="text-accent-text">
                {toPersianDigits(m.phone)}
              </a>
              <span className="text-xs text-muted">{formatJalaliDateTime(m.createdAt)}</span>
              <StatusPill on={m.handled} onLabel="بررسی شد" offLabel="جدید" />
            </div>
            <p className="whitespace-pre-line break-words text-sm leading-7">{m.message}</p>
            <form action={setMessageHandledAction}>
              <input type="hidden" name="id" value={m.id} />
              <input type="hidden" name="handled" value={m.handled ? "0" : "1"} />
              <Button type="submit" size="sm" variant="secondary">
                {m.handled ? "علامت به‌عنوان جدید" : "علامت به‌عنوان بررسی‌شده"}
              </Button>
            </form>
          </Card>
        ))}
      </div>
    </>
  );
}
