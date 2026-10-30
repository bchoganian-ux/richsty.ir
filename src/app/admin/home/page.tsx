import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listHomeSectionsForAdmin } from "@/lib/cms/content-queries";
import { deleteHomeSectionAction, moveHomeSectionAction } from "@/lib/cms/content-actions";
import { HOME_SECTION_LABELS } from "@/lib/cms/content-schema";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton, MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { HomeSectionForm } from "./section-form";

export const metadata: Metadata = { title: "صفحه اصلی", robots: { index: false } };

export default async function AdminHomePage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/home");
  if (forbidden) return <Forbidden />;
  const sections = await listHomeSectionsForAdmin();
  return (
    <>
      <AdminPageHeader title="بخش‌های صفحه اصلی" description="بخش‌های فعال به همین ترتیب در صفحه اصلی نمایش داده می‌شوند." />
      <Card className="space-y-3 p-4">
        {sections.length === 0 && <p className="text-sm text-muted">هنوز بخشی ندارد.</p>}
        {sections.map((s, idx) => (
          <div key={s.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="home-section-row">
            <MoveButtons id={s.id} action={moveHomeSectionAction} first={idx === 0} last={idx === sections.length - 1} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{HOME_SECTION_LABELS[s.type]}</span>
                <StatusPill on={s.isActive} onLabel="فعال" offLabel="غیرفعال" />
              </div>
              <HomeSectionForm section={s} />
            </div>
            <ConfirmDeleteButton id={s.id} label={s.title} action={deleteHomeSectionAction} />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن بخش</summary>
        <div className="mt-4">
          <HomeSectionForm />
        </div>
      </details>
    </>
  );
}
