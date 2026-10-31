import type { Metadata } from "next";
import { getHomeSections, getPublishedTeam } from "@/lib/cms/content-queries";
import { getSiteSettings } from "@/lib/cms/queries";
import { pageMetadata, siteUrl } from "@/lib/seo";
import { jsonLd, localBusinessJsonLd } from "@/lib/seo-jsonld";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicPortfolio, cachedPublicPosts, cachedServiceCatalog } from "@/lib/public-cache";
import { HomeSections } from "@/components/home/home-sections";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/" });
}

export default async function HomePage() {
  const [sections, settings] = await Promise.all([getHomeSections(), getSiteSettings()]);
  const has = (t: string) => sections.some((s) => s.type === t);
  const [team, catalog, unit, portfolio, posts] = await Promise.all([
    has("TEAM") ? getPublishedTeam() : [],
    has("SERVICES_PLACEHOLDER") ? cachedServiceCatalog() : { categories: [], services: [] },
    getPriceUnit(),
    has("PORTFOLIO") ? cachedPublicPortfolio({ take: 8 }).then((r) => r.items) : [],
    has("LATEST_POSTS") ? cachedPublicPosts({ page: 1, take: 3 }).then((r) => r.posts).catch(() => []) : [],
  ]);
  const business = localBusinessJsonLd(settings, `${siteUrl()}/`);
  return (
    <>
      {business && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(business) }} />}
      <HomeSections sections={sections} settings={settings} team={team} catalog={catalog} unit={unit} portfolio={portfolio} posts={posts} />
    </>
  );
}
