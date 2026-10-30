import type { Metadata } from "next";
import { getHomeSections, getPublishedTeam } from "@/lib/cms/content-queries";
import { getSiteSettings } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/seo";
import { getPriceUnit, getServiceCatalog } from "@/lib/catalog/queries";
import { HomeSections } from "@/components/home/home-sections";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/" });
}

export default async function HomePage() {
  const [sections, settings] = await Promise.all([getHomeSections(), getSiteSettings()]);
  const has = (t: string) => sections.some((s) => s.type === t);
  const [team, catalog, unit] = await Promise.all([
    has("TEAM") ? getPublishedTeam() : [],
    has("SERVICES_PLACEHOLDER") ? getServiceCatalog() : { categories: [], services: [] },
    getPriceUnit(),
  ]);
  return <HomeSections sections={sections} settings={settings} team={team} catalog={catalog} unit={unit} />;
}
