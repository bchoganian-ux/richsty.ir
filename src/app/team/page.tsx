import type { Metadata } from "next";
import { getPublishedTeam } from "@/lib/cms/content-queries";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { TeamCard } from "@/components/content/team-card";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "تیم ما", description: "آشنایی با آرایشگرها و متخصصان مجموعه.", path: "/team" });
}

export default async function TeamPage() {
  const team = await getPublishedTeam();
  return (
    <PageShell title="تیم ما" lead="آشنایی با آرایشگرها و متخصصان مجموعه." wide>
      {team.length === 0 ? (
        <p className="text-muted" data-testid="team-empty">
          معرفی اعضای تیم به‌زودی اضافه می‌شود.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="team-grid">
          {team.map((m) => (
            <TeamCard key={m.id} member={m} />
          ))}
        </div>
      )}
    </PageShell>
  );
}
