import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicProduct } from "@/lib/public-cache";
import { markdownToText } from "@/lib/cms/markdown";
import { toPersianDigits } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { RichText } from "@/components/content/rich-text";
import { Gallery, Price } from "@/components/catalog/catalog-ui";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { AddToCartForm } from "@/components/shop/shop-forms";
import { getCurrentUser } from "@/lib/auth/current-user";

const valid = (slug: string) => /^[a-z0-9-]{2,80}$/.test(slug);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = valid(slug) ? await cachedPublicProduct(slug) : null;
  if (!p) return {};
  return pageMetadata({ title: p.name, description: p.description ? markdownToText(p.description) : null, path: `/shop/${p.slug}`, image: p.images[0] ? { url: p.images[0].url, alt: p.images[0].alt, width: p.images[0].width, height: p.images[0].height } : null });
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, unit, user] = await Promise.all([valid(slug) ? cachedPublicProduct(slug) : null, getPriceUnit(), getCurrentUser()]);
  if (!p) notFound();
  const inStock = p.stock === null || p.stock > 0;
  return (
    <PageShell title={p.name} lead={p.category?.name}>
      <div className="space-y-8">
        <Card className="flex flex-wrap items-center justify-between gap-4" data-testid="product-buy">
          <div className="space-y-1">
            <Price rials={p.priceRials} unit={unit} className="text-2xl font-black" />
            <p className="text-sm text-muted">
              {p.stock === null ? "موجود" : p.stock > 0 ? `موجودی: ${toPersianDigits(String(p.stock))}` : "ناموجود"}
            </p>
          </div>
          {inStock &&
            (user?.role === "CUSTOMER" ? (
              <AddToCartForm productId={p.id} max={Math.min(20, p.stock ?? 20)} />
            ) : !user ? (
              <ButtonLink href={`/login?next=${encodeURIComponent(`/shop/${p.slug}`)}`} variant="secondary">
                برای خرید وارد شوید
              </ButtonLink>
            ) : null)}
        </Card>
        <Gallery images={p.images} />
        {p.description && <RichText source={p.description} />}
      </div>
    </PageShell>
  );
}
