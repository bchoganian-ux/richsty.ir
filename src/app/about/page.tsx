import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedPage } from "@/lib/cms/content-queries";
import { SYSTEM_PAGES } from "@/lib/cms/content-schema";
import { markdownToText } from "@/lib/cms/markdown";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";

async function load() {
  const page = await getPublishedPage(SYSTEM_PAGES.ABOUT);
  return page?.kind === "ABOUT" ? page : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await load();
  if (!page) return {};
  return pageMetadata({ title: page.seoTitle || page.title, description: page.seoDescription || markdownToText(page.body), path: "/about" });
}

export default async function AboutPage() {
  const page = await load();
  if (!page) notFound();
  return (
    <PageShell title={page.title}>
      <RichText source={page.body} />
    </PageShell>
  );
}
