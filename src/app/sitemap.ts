import type { MetadataRoute } from "next";
import { listPublishedPagesForSitemap } from "@/lib/cms/content-queries";
import { listPublicCatalogForSitemap } from "@/lib/catalog/queries";
import { listPublishedPostsForSitemap } from "@/lib/blog/service";
import { listPublishedPortfolioForSitemap } from "@/lib/portfolio/queries";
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
    { url: `${base}/careers`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${base}/services`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/packages`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/shop`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/portfolio`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/blog`, changeFrequency: "weekly", priority: 0.7 },
  ];
  try {
    for (const p of await listPublishedPagesForSitemap())
      entries.push({ url: `${base}${publicPagePath(p)}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: p.kind === "LEGAL" ? 0.3 : 0.6 });
    const c = await listPublicCatalogForSitemap();
    for (const s of c.services) entries.push({ url: `${base}/services/${s.slug}`, lastModified: s.updatedAt, changeFrequency: "monthly", priority: 0.8 });
    for (const p of c.packages) entries.push({ url: `${base}/packages/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: 0.6 });
    for (const p of c.products) entries.push({ url: `${base}/shop/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: 0.5 });
    for (const e of await listPublishedPortfolioForSitemap()) entries.push({ url: `${base}/portfolio/${e.id}`, lastModified: e.updatedAt, changeFrequency: "monthly", priority: 0.5 });
    for (const p of await listPublishedPostsForSitemap()) entries.push({ url: `${base}/blog/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "monthly", priority: 0.6 });
  } catch (error) {
    logger.error("sitemap pages unavailable", { error });
  }
  return entries;
}
