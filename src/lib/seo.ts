import "server-only";
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/cms/queries";

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Per-page metadata: title/description (falling back to site defaults), canonical URL and Open Graph. */
export async function pageMetadata({ title, description, path }: { title?: string; description?: string | null; path: string }): Promise<Metadata> {
  const s = await getSiteSettings();
  const desc = description || s.seoDescription || s.tagline;
  const ogTitle = title ? `${title} | ${s.businessName}` : s.seoTitle || s.businessName;
  return {
    ...(title ? { title } : {}),
    description: desc,
    alternates: { canonical: path },
    openGraph: { title: ogTitle, description: desc, url: path, siteName: s.businessName, locale: "fa_IR", type: "website" },
  };
}
