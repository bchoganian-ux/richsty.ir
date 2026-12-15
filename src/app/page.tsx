import type { Metadata } from "next";
import { getPublishedTeam } from "@/lib/cms/content-queries";
import { getSiteSettings } from "@/lib/cms/queries";
import { pageMetadata, siteUrl } from "@/lib/seo";
import { jsonLd, localBusinessJsonLd } from "@/lib/seo-jsonld";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicPortfolio, cachedPublicPosts, cachedServiceCatalog } from "@/lib/public-cache";
import {
  getActiveSubscriptionPlans,
  getMarketplaceStats,
  getMonetizationSettings,
  getPublicSalons,
} from "@/lib/salons/queries";
import { MarketplaceHome } from "@/components/home/marketplace-home";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/" });
}

export default async function HomePage() {
  const [settings, salons, stats, team, catalog, unit, portfolio, posts, plans, monetization] = await Promise.all([
    getSiteSettings(),
    getPublicSalons({ take: 8 }),
    getMarketplaceStats(),
    getPublishedTeam(),
    cachedServiceCatalog(),
    getPriceUnit(),
    cachedPublicPortfolio({ take: 8 }).then((r) => r.items).catch(() => []),
    cachedPublicPosts({ page: 1, take: 3 }).then((r) => r.posts).catch(() => []),
    getActiveSubscriptionPlans(),
    getMonetizationSettings(),
  ]);

  const business = localBusinessJsonLd(settings, `${siteUrl()}/`);

  return (
    <>
      {business && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(business) }} />}
      <MarketplaceHome
        settings={settings}
        salons={salons}
        stats={stats}
        catalog={catalog}
        unit={unit}
        team={team}
        portfolio={portfolio}
        posts={posts}
        plans={plans}
        enableSubscriptions={monetization.enableSubscriptions}
      />
    </>
  );
}
