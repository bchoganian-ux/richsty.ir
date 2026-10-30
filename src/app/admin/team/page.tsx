import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listStylistsForAdmin, listTeamForAdmin } from "@/lib/cms/content-queries";
import { deleteTeamMemberAction, moveTeamMemberAction } from "@/lib/cms/content-actions";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton, MoveButtons, StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { TeamMemberForm } from "./member-form";

export const metadata: Metadata = { title: "تیم", robots: { index: false } };

export default async function AdminTeamPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/team");
  if (forbidden) return <Forbidden />;
  const [members, stylists] = await Promise.all([listTeamForAdmin(), listStylistsForAdmin()]);
  return (
    <>
      <AdminPageHeader title="تیم" description="فقط اعضای منتشرشده در صفحه تیم دیده می‌شوند. شماره تلفن و ایمیل آرایشگرها هرگز نمایش داده نمی‌شود." />
      <Card className="space-y-3 p-4">
        {members.length === 0 && <p className="text-sm text-muted">هنوز عضوی ندارد.</p>}
        {members.map((m, idx) => (
          <div key={m.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="team-member-row">
            <MoveButtons id={m.id} action={moveTeamMemberAction} first={idx === 0} last={idx === members.length - 1} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{m.displayName}</span>
                <StatusPill on={m.isPublished} />
              </div>
              <TeamMemberForm
                stylists={stylists}
                member={{
                  id: m.id,
                  displayName: m.displayName,
                  title: m.title,
                  bio: m.bio,
                  specialties: Array.isArray(m.specialties) ? m.specialties.filter((s): s is string => typeof s === "string") : [],
                  userId: m.userId,
                  isPublished: m.isPublished,
                  photo: m.photo ? { url: `/media/${m.photo.thumbPath ?? m.photo.path}`, alt: m.photo.alt } : null,
                }}
              />
            </div>
            <ConfirmDeleteButton id={m.id} label={m.displayName} action={deleteTeamMemberAction} />
          </div>
        ))}
      </Card>
      <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن عضو تیم</summary>
        <div className="mt-4">
          <TeamMemberForm stylists={stylists} />
        </div>
      </details>
    </>
  );
}
