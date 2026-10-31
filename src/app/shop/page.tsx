import type { Metadata } from "next";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedShopCatalog } from "@/lib/public-cache";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { CatalogCard, EmptyCatalog, Price } from "@/components/catalog/catalog-ui";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "فروشگاه", description: "محصولات مراقبت مو و پوست.", path: "/shop" });
}

export default async function ShopPage() {
  const [{ categories, products }, unit] = await Promise.all([cachedShopCatalog(), getPriceUnit()]);
  const groups = [
    ...categories.map((c) => ({ ...c, items: products.filter((p) => p.categoryId === c.id) })),
    { id: "other", name: "سایر محصولات", description: null, items: products.filter((p) => !p.categoryId) },
  ].filter((g) => g.items.length > 0);
  return (
    <PageShell title="فروشگاه" wide>
      {groups.length === 0 ? (
        <EmptyCatalog text="محصولات فروشگاه به‌زودی اضافه می‌شوند." />
      ) : (
        <div className="space-y-12">
          {groups.map((g) => (
            <section key={g.id} aria-labelledby={`pcat-${g.id}`}>
              <h2 id={`pcat-${g.id}`} className="text-xl font-bold">
                {g.name}
              </h2>
              {g.description && <p className="text-sm text-muted">{g.description}</p>}
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {g.items.map((p) => (
                  <CatalogCard key={p.id} href={`/shop/${p.slug}`} title={p.name} image={p.images[0]}>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                      <Price rials={p.priceRials} unit={unit} className="font-medium text-accent-text" />
                      {p.stock === 0 && <span className="text-xs text-danger">ناموجود</span>}
                    </div>
                  </CatalogCard>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}
