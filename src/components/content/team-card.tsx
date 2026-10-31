import { UserRound } from "lucide-react";
import type { PublicTeamMember } from "@/lib/cms/content-queries";
import { Card } from "@/components/ui/card";
import { ResponsiveImg } from "@/components/ui/responsive-img";

/** Public team member card. Receives only public fields (see getPublishedTeam). */
export function TeamCard({ member, headingLevel = "h2" }: { member: PublicTeamMember; headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;
  return (
    <Card className="flex flex-col gap-4 p-5" data-testid="team-card">
      <div className="aspect-square w-full overflow-hidden rounded-xl bg-surface-2">
        {member.photo ? (
          <ResponsiveImg src={member.photo.url} thumb={member.photo.thumbUrl} alt={member.photo.alt} width={member.photo.width} height={member.photo.height} sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 100vw" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted">
            <UserRound className="h-12 w-12" aria-hidden />
          </div>
        )}
      </div>
      <div>
        <H className="font-bold">{member.displayName}</H>
        {member.title && <p className="text-sm text-accent-text">{member.title}</p>}
      </div>
      {member.bio && <p className="whitespace-pre-line text-sm leading-7 text-muted">{member.bio}</p>}
      {member.specialties.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="تخصص‌ها">
          {member.specialties.map((s) => (
            <li key={s} className="rounded-full border border-border px-3 py-0.5 text-xs text-muted">
              {s}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
