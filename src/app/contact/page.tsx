import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedPage } from "@/lib/cms/content-queries";
import { SYSTEM_PAGES } from "@/lib/cms/content-schema";
import { markdownToText } from "@/lib/cms/markdown";
import { getSiteSettings } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";
import { ContactDetails } from "@/components/content/contact-details";
import { Card } from "@/components/ui/card";
import { ContactForm } from "./contact-form";

async function load() {
  const page = await getPublishedPage(SYSTEM_PAGES.CONTACT);
  return page?.kind === "CONTACT" ? page : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await load();
  if (!page) return {};
  return pageMetadata({ title: page.seoTitle || page.title, description: page.seoDescription || markdownToText(page.body), path: "/contact" });
}

export default async function ContactPage() {
  const [page, settings] = await Promise.all([load(), getSiteSettings()]);
  if (!page) notFound();
  return (
    <PageShell title={page.title} wide>
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          {page.body && <RichText source={page.body} />}
          <ContactDetails settings={settings} headingLevel="h2" />
        </div>
        <Card>
          <h2 className="mb-4 font-bold">ارسال پیام</h2>
          <ContactForm />
        </Card>
      </div>
    </PageShell>
  );
}
