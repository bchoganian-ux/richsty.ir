import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedPage } from "@/lib/cms/content-queries";
import { markdownToText } from "@/lib/cms/markdown";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";

// Legal and custom pages. About/contact have their own routes and are not served here.
async function load(slug: string) {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const page = await getPublishedPage(slug);
  return page && (page.kind === "LEGAL" || page.kind === "CUSTOM") ? page : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) return {};
  return pageMetadata({ title: page.seoTitle || page.title, description: page.seoDescription || markdownToText(page.body), path: `/p/${page.slug}` });
}

export default async function ContentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) notFound();
  return (
    <PageShell title={page.title}>
      <RichText source={page.body} />
    </PageShell>
  );
}
