import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listBadgesForAdmin } from "@/lib/cms/content-queries";
import { deleteBadgeAction, moveBadgeAction } from "@/lib/cms/content-actions";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton, MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { BadgeForm } from "./badge-form";

export const metadata: Metadata = { title: "نمادهای اعتماد", robots: { index: false } };

export default async function AdminBadgesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/badges");
  if (forbidden) return <Forbidden />;
  const badges = await listBadgesForAdmin();
  return (
    <>
      <AdminPageHeader
        title="نمادهای اعتماد"
        description="فقط نمادهای واقعی و معتبر (مثل اینماد یا ساماندهی) را اضافه کنید. نمادهای منتشرشده در فوتر سایت نمایش داده می‌شوند."
      />
      <Card className="space-y-3 p-4">
        {badges.length === 0 && <p className="text-sm text-muted">هنوز نمادی ثبت نشده است.</p>}
        {badges.map((b, idx) => (
          <div key={b.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="badge-row">
            <MoveButtons id={b.id} action={moveBadgeAction} first={idx === 0} last={idx === badges.length - 1} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{b.title}</span>
                <StatusPill on={b.isPublished} />
              </div>
              <BadgeForm
                badge={{ id: b.id, title: b.title, linkUrl: b.linkUrl, isPublished: b.isPublished, image: { url: `/media/${b.image.thumbPath ?? b.image.path}`, alt: b.image.alt } }}
              />
            </div>
            <ConfirmDeleteButton id={b.id} label={b.title} action={deleteBadgeAction} />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن نماد</summary>
        <div className="mt-4">
          <BadgeForm />
        </div>
      </details>
    </>
  );
}
