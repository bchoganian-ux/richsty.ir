import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicPost } from "@/lib/blog/service";
import { getSiteSettings } from "@/lib/cms/queries";
import { markdownToText } from "@/lib/cms/markdown";
import { pageMetadata, siteUrl } from "@/lib/seo";
import { formatJalaliDateTime } from "@/lib/format";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";

const valid = (s: string) => /^[a-z0-9-]{2,80}$/.test(s);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = valid(slug) ? await getPublicPost(slug) : null;
  if (!p) return {};
  const base = await pageMetadata({ title: p.seoTitle || p.title, description: p.seoDescription || p.excerpt || markdownToText(p.body), path: `/blog/${p.slug}` });
  return { ...base, openGraph: { ...base.openGraph, type: "article", publishedTime: p.publishedAt?.toISOString(), images: p.image ? [{ url: p.image.url, alt: p.image.alt }] : undefined } };
}

/** JSON for a <script type="application/ld+json">: "<" escaped so text can never close the script tag. */
function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = valid(slug) ? await getPublicPost(slug) : null;
  if (!p) notFound();
  const site = await getSiteSettings();
  const base = siteUrl();
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title.slice(0, 110),
    datePublished: p.publishedAt?.toISOString(),
    dateModified: p.updatedAt.toISOString(),
    author: { "@type": "Organization", name: site.businessName },
    publisher: { "@type": "Organization", name: site.businessName },
    mainEntityOfPage: `${base}/blog/${p.slug}`,
    ...(p.image ? { image: [`${base}${p.image.url}`] } : {}),
    ...(p.excerpt ? { description: p.excerpt } : {}),
  };
  return (
    <PageShell title={p.title} lead={[p.category?.name, p.publishedAt && formatJalaliDateTime(p.publishedAt).split("،")[0], p.author?.name && `نویسنده: ${p.author.name}`].filter(Boolean).join(" · ")}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <article className="space-y-6">
        {p.image && (
          // eslint-disable-next-line @next/next/no-img-element -- our own public WebP
          <img src={p.image.url} alt={p.image.alt} width={p.image.width} height={p.image.height} className="w-full rounded-2xl object-cover" />
        )}
        <RichText source={p.body} />
        {p.tags.length > 0 && (
          <ul className="flex flex-wrap gap-2 text-sm" aria-label="برچسب‌ها">
            {p.tags.map((t) => (
              <li key={t.slug}>
                <Link href={`/blog?tag=${t.slug}`} className="rounded-full border border-border px-3 py-1 text-muted hover:bg-surface-2">
                  #{t.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </article>
    </PageShell>
  );
}
