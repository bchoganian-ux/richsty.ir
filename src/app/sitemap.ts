import type { MetadataRoute } from "next";
import { listPublishedPagesForSitemap } from "@/lib/cms/content-queries";
import { publicPagePath } from "@/lib/cms/paths";
import { logger } from "@/lib/logger";
import { siteUrl } from "@/lib/seo";

// Built per request so newly published pages appear without a rebuild.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/team`, changeFrequency: "monthly", priority: 0.7 },
  ];
  try {
    for (const p of await listPublishedPagesForSitemap())
      entries.push({ url: `${base}${publicPagePath(p)}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: p.kind === "LEGAL" ? 0.3 : 0.6 });
  } catch (error) {
    logger.error("sitemap pages unavailable", { error });
  }
  return entries;
}
