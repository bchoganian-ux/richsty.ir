import Link from "next/link";
import { ArrowLeft, Scissors } from "lucide-react";
import type { PublicHomeSection, PublicTeamMember } from "@/lib/cms/content-queries";
import type { SiteSettings } from "@/lib/cms/schema";
import { isSafeMenuHref } from "@/lib/cms/schema";
import { RichText } from "@/components/content/rich-text";
import { TeamCard } from "@/components/content/team-card";
import { ContactDetails } from "@/components/content/contact-details";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function Cta({ section, size = "md", variant = "primary" }: { section: PublicHomeSection; size?: "md" | "lg"; variant?: "primary" | "secondary" }) {
  const { ctaLabel: label, ctaHref: href } = section;
  if (!label || !href || !isSafeMenuHref(href)) return null;
  if (href.startsWith("/"))
    return (
      <ButtonLink href={href} size={size} variant={variant}>
        {label}
      </ButtonLink>
    );
  return (
    <a href={href} rel="noopener noreferrer" className={buttonClass(variant, size)}>
      {label}
    </a>
  );
}

/** Renders the admin-managed home sections in order. Only the first HERO uses h1. */
export function HomeSections({ sections: given, settings, team }: { sections: PublicHomeSection[]; settings: SiteSettings; team: PublicTeamMember[] }) {
  // Nothing configured (or DB unavailable): a plain hero from the site settings.
  const sections: PublicHomeSection[] = given.length
    ? given
    : [{ id: "default", type: "HERO", title: settings.tagline, subtitle: null, body: null, ctaLabel: null, ctaHref: null }];
  const heroIndex = sections.findIndex((s) => s.type === "HERO");
  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 pb-8 md:space-y-24" data-testid="home-sections">
      {heroIndex === -1 && <h1 className="sr-only">{settings.businessName}</h1>}
      {sections.map((s, i) => {
        switch (s.type) {
          case "HERO": {
            const H = i === heroIndex ? "h1" : "h2";
            return (
              <section key={s.id} className="pt-16 md:pt-24" data-testid="home-section-HERO">
                <p className="text-sm font-medium text-accent-text">{settings.businessName}</p>
                <H className="mt-3 max-w-2xl text-3xl font-black leading-tight md:text-5xl">{s.title}</H>
                {s.subtitle && <p className="mt-4 max-w-xl text-lg text-muted">{s.subtitle}</p>}
                {s.body && <RichText source={s.body} className="mt-4 max-w-xl text-muted" />}
                <div className="mt-8 flex flex-wrap gap-3">
                  <Cta section={s} size="lg" />
                </div>
              </section>
            );
          }
          case "SERVICES_PLACEHOLDER":
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-SERVICES_PLACEHOLDER">
                <Card className="flex flex-col gap-4 md:flex-row md:items-center">
                  <Scissors className="h-8 w-8 shrink-0 text-accent-text" aria-hidden />
                  <div className="flex-1">
                    <h2 id={`hs-${s.id}`} className="text-xl font-bold">
                      {s.title}
                    </h2>
                    {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                    {s.body && <RichText source={s.body} className="mt-2 text-sm text-muted" />}
                  </div>
                  <span className="self-start rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">به‌زودی</span>
                </Card>
              </section>
            );
          case "TEAM":
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-TEAM">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                      {s.title}
                    </h2>
                    {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                  </div>
                  {team.length > 0 && (
                    <Link href="/team" className="inline-flex items-center gap-1 text-sm text-accent-text">
                      همه اعضای تیم
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                    </Link>
                  )}
                </div>
                {team.length > 0 ? (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {team.slice(0, 4).map((m) => (
                      <TeamCard key={m.id} member={m} headingLevel="h3" />
                    ))}
                  </div>
                ) : (
                  <p className="text-muted">معرفی اعضای تیم به‌زودی اضافه می‌شود.</p>
                )}
              </section>
            );
          case "CONTACT":
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-CONTACT">
                <Card className="grid gap-6 md:grid-cols-2">
                  <div>
                    <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                      {s.title}
                    </h2>
                    {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                    {s.body && <RichText source={s.body} className="mt-3 text-sm text-muted" />}
                    <div className="mt-6">
                      <Cta section={s} variant="secondary" />
                    </div>
                  </div>
                  <ContactDetails settings={settings} headingLevel="h3" />
                </Card>
              </section>
            );
          case "CTA":
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-CTA">
                <div className="rounded-3xl bg-accent px-6 py-10 text-center text-accent-fg md:px-12">
                  <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                    {s.title}
                  </h2>
                  {s.subtitle && <p className="mt-2 opacity-90">{s.subtitle}</p>}
                  {s.body && <RichText source={s.body} className="mx-auto mt-3 max-w-xl opacity-90" />}
                  {s.ctaLabel && (
                    <div className="mt-6 flex justify-center">
                      <Cta section={s} variant="secondary" />
                    </div>
                  )}
                </div>
              </section>
            );
          default:
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid={`home-section-${s.type}`}>
                <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                  {s.title}
                </h2>
                {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                {s.body && <RichText source={s.body} className="mt-4 max-w-3xl" />}
                <div className="mt-6">
                  <Cta section={s} variant="secondary" />
                </div>
              </section>
            );
        }
      })}
    </div>
  );
}
