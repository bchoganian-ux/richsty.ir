import "server-only";
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/cms/queries";

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Default share image (generated, brand only — no invented content). */
export const DEFAULT_OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Rich Style" };

export type SeoImage = { url: string; alt: string; width?: number; height?: number };

/**
 * Per-page metadata: title/description (falling back to site defaults), self-referencing canonical URL,
 * Open Graph + Twitter card. `image` = the page's own public image (default: DEFAULT_OG_IMAGE).
 * `noindex` for thin/duplicate variants (e.g. search results) — still followed.
 */
export async function pageMetadata({ title, description, path, image, noindex }: { title?: string; description?: string | null; path: string; image?: SeoImage | null; noindex?: boolean }): Promise<Metadata> {
  const s = await getSiteSettings();
  const desc = description || s.seoDescription || s.tagline;
  const ogTitle = title ? `${title} | ${s.businessName}` : s.seoTitle || s.businessName;
  const img = image ?? DEFAULT_OG_IMAGE;
  return {
    ...(title ? { title } : {}),
    description: desc,
    alternates: { canonical: path },
    openGraph: { title: ogTitle, description: desc, url: path, siteName: s.businessName, locale: "fa_IR", type: "website", images: [img] },
    twitter: { card: "summary_large_image", title: ogTitle, description: desc, images: [img.url] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Canonical path of a paginated list: page 1 = the bare path, others keep ?page=N (filters dropped). */
export function pagedPath(path: string, page: number) {
  return page > 1 ? `${path}?page=${page}` : path;
}
