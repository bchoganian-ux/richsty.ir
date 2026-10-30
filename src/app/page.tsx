import type { Metadata } from "next";
import { getHomeSections, getPublishedTeam } from "@/lib/cms/content-queries";
import { getSiteSettings } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/seo";
import { HomeSections } from "@/components/home/home-sections";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/" });
}

export default async function HomePage() {
  const [sections, settings] = await Promise.all([getHomeSections(), getSiteSettings()]);
  const team = sections.some((s) => s.type === "TEAM") ? await getPublishedTeam() : [];
  return <HomeSections sections={sections} settings={settings} team={team} />;
}
