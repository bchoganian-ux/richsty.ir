import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicService } from "@/lib/public-cache";
import { CategoryIcon } from "@/lib/catalog/icons";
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
  const s = valid(slug) ? await cachedPublicService(slug) : null;
  if (!s) return {};
  return pageMetadata({ title: s.name, description: s.description ? markdownToText(s.description) : null, path: `/services/${s.slug}`, image: s.images[0] ? { url: s.images[0].url, alt: s.images[0].alt, width: s.images[0].width, height: s.images[0].height } : null });
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [s, unit] = await Promise.all([valid(slug) ? cachedPublicService(slug) : null, getPriceUnit()]);
  if (!s) notFound();
  return (
    <PageShell title={s.name} lead={s.category?.name}>
      <div className="space-y-8">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            {s.icon && (
              <p data-testid="service-icon" data-icon={s.icon}>
                <CategoryIcon name={s.icon} className="h-8 w-8 text-accent-text" />
              </p>
            )}
            {s.category && (
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <CategoryIcon name={s.category.icon} className="h-4 w-4" />
                {s.category.name}
              </p>
            )}
            <Price rials={s.priceRials} unit={unit} className="text-2xl font-black" />
            <div>
              <Duration min={s.durationMin} />
            </div>
          </div>
          {s.isBookable && s.priceRials != null && s.durationMin != null && (
            <ButtonLink href={`/book?service=${s.slug}`} size="lg" data-testid="book-button">
              <CalendarCheck className="h-5 w-5" aria-hidden />
              رزرو نوبت
            </ButtonLink>
          )}
        </Card>
        <Gallery images={s.images} />
        {s.description && <RichText source={s.description} />}
        {s.packages.length > 0 && (
          <section aria-labelledby="in-packages">
            <h2 id="in-packages" className="mb-2 font-bold">
              این خدمت در پکیج‌های زیر هم هست
            </h2>
            <ul className="flex flex-wrap gap-2">
              {s.packages.map((p) => (
                <li key={p.slug}>
                  <Link href={`/packages/${p.slug}`} className="inline-block rounded-full border border-border px-3 py-1 text-sm hover:bg-surface-2">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </PageShell>
  );
}
