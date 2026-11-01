import Link from "next/link";
import { ArrowLeft, Scissors } from "lucide-react";
import type { PublicHomeSection, PublicTeamMember } from "@/lib/cms/content-queries";
import type { PublicServiceCatalog } from "@/lib/catalog/queries";
import { CategoryIcon } from "@/lib/catalog/icons";
import type { PriceUnitName } from "@/lib/money";
import { CatalogCard, Duration, Price } from "@/components/catalog/catalog-ui";
import type { PublicPortfolioItem } from "@/lib/portfolio/queries";
import type { PublicPostCard } from "@/lib/blog/service";
import { PortfolioCarousel } from "@/components/portfolio/carousel";
import { PostCard } from "@/components/blog/post-card";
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
export function HomeSections({
  sections: given,
  settings,
  team,
  catalog,
  unit,
  portfolio = [],
  posts = [],
}: {
  sections: PublicHomeSection[];
  settings: SiteSettings;
  team: PublicTeamMember[];
  catalog: PublicServiceCatalog;
  unit: PriceUnitName;
  portfolio?: PublicPortfolioItem[];
  posts?: PublicPostCard[];
}) {
  const featured = catalog.services.filter((s) => s.isFeatured).slice(0, 6);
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
            if (catalog.categories.length > 0 || featured.length > 0)
              return (
                <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-SERVICES">
                  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                        {s.title}
                      </h2>
                      {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                    </div>
                    <Link href="/services" className="inline-flex items-center gap-1 text-sm text-accent-text">
                      همه خدمات
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                  {catalog.categories.length > 0 && (
                    <ul className="mb-6 flex flex-wrap gap-2" aria-label="دسته‌های خدمات">
                      {catalog.categories.map((c) => (
                        <li key={c.id}>
                          <Link href="/services" className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm hover:border-accent">
                            <CategoryIcon name={c.icon} className="h-4 w-4 text-accent-text" />
                            {c.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {featured.length > 0 && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {featured.map((f) => (
                        <CatalogCard key={f.id} href={`/services/${f.slug}`} title={f.name} image={f.images[0]} icon={f.icon}>
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                            <Price rials={f.priceRials} unit={unit} className="font-medium text-accent-text" />
                            <Duration min={f.durationMin} />
                          </div>
                        </CatalogCard>
                      ))}
                    </div>
                  )}
                </section>
              );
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
          case "PORTFOLIO":
            if (portfolio.length === 0) return null; // nothing published (with consent) yet
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-PORTFOLIO">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                      {s.title}
                    </h2>
                    {s.subtitle && <p className="mt-1 text-muted">{s.subtitle}</p>}
                  </div>
                  <Link href="/portfolio" className="inline-flex items-center gap-1 text-sm text-accent-text">
                    همه نمونه‌کارها
                    <ArrowLeft className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
                <PortfolioCarousel label={s.title} slides={portfolio.map((p) => ({ id: p.id, title: p.serviceName, subtitle: p.category?.name ?? null, image: { url: p.after.url, thumbUrl: p.after.thumbUrl, alt: p.after.alt, width: p.after.width, height: p.after.height } }))} />
              </section>
            );
          case "LATEST_POSTS":
            if (posts.length === 0) return null;
            return (
              <section key={s.id} aria-labelledby={`hs-${s.id}`} data-testid="home-section-LATEST_POSTS">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <h2 id={`hs-${s.id}`} className="text-2xl font-bold">
                    {s.title}
                  </h2>
                  <Link href="/blog" className="inline-flex items-center gap-1 text-sm text-accent-text">
                    همه مطالب
                    <ArrowLeft className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {posts.map((p) => (
                    <PostCard key={p.id} post={p} headingLevel="h3" />
                  ))}
                </div>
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
