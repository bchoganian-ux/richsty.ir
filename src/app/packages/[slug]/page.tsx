import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicPackage } from "@/lib/public-cache";
import { markdownToText } from "@/lib/cms/markdown";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";
import { Duration, Gallery, Price } from "@/components/catalog/catalog-ui";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const valid = (slug: string) => /^[a-z0-9-]{2,80}$/.test(slug);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = valid(slug) ? await cachedPublicPackage(slug) : null;
  if (!p) return {};
  return pageMetadata({ title: p.name, description: p.description ? markdownToText(p.description) : null, path: `/packages/${p.slug}`, image: p.images[0] ? { url: p.images[0].url, alt: p.images[0].alt, width: p.images[0].width, height: p.images[0].height } : null });
}

export default async function PackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, unit] = await Promise.all([valid(slug) ? cachedPublicPackage(slug) : null, getPriceUnit()]);
  if (!p) notFound();
  return (
    <PageShell title={p.name}>
      <div className="space-y-8">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <Price rials={p.priceRials} unit={unit} className="text-2xl font-black" />
            <div>
              <Duration min={p.duration} />
            </div>
          </div>
          {p.isBookable && (
            <ButtonLink href={`/book?package=${p.slug}`} size="lg" data-testid="book-button">
              <CalendarCheck className="h-5 w-5" aria-hidden />
              رزرو نوبت
            </ButtonLink>
          )}
        </Card>
        <section aria-labelledby="pkg-services">
          <h2 id="pkg-services" className="mb-2 font-bold">
            خدمات این پکیج
          </h2>
          <ul className="list-disc space-y-1 ps-6">
            {p.services.map((s) => (
              <li key={s.service.slug}>
                {s.service.isActive ? (
                  <Link href={`/services/${s.service.slug}`} className="text-accent-text underline underline-offset-4">
                    {s.service.name}
                  </Link>
                ) : (
                  s.service.name
                )}
              </li>
            ))}
          </ul>
        </section>
        <Gallery images={p.images} />
        {p.description && <RichText source={p.description} />}
      </div>
    </PageShell>
  );
}
