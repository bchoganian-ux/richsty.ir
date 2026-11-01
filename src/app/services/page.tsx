import type { Metadata } from "next";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedServiceCatalog } from "@/lib/public-cache";
import { CategoryIcon } from "@/lib/catalog/icons";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { CatalogCard, Duration, EmptyCatalog, Price } from "@/components/catalog/catalog-ui";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "خدمات", description: "فهرست خدمات، قیمت‌ها و مدت هر خدمت.", path: "/services" });
}

export default async function ServicesPage() {
  const [{ categories, services }, unit] = await Promise.all([cachedServiceCatalog(), getPriceUnit()]);
  const groups = [
    ...categories.map((c) => ({ ...c, items: services.filter((s) => s.categoryId === c.id) })),
    { id: "other", name: "سایر خدمات", description: null, icon: "star", items: services.filter((s) => !s.categoryId) },
  ].filter((g) => g.items.length > 0);
  return (
    <PageShell title="خدمات" lead="قیمت‌ها و مدت تقریبی هر خدمت." wide>
      {groups.length === 0 ? (
        <EmptyCatalog text="فهرست خدمات به‌زودی توسط مجموعه اضافه می‌شود." />
      ) : (
        <div className="space-y-12">
          {groups.map((g) => (
            <section key={g.id} aria-labelledby={`cat-${g.id}`} data-testid="service-group">
              <h2 id={`cat-${g.id}`} className="mb-1 flex items-center gap-2 text-xl font-bold">
                <CategoryIcon name={g.icon} className="h-5 w-5 text-accent-text" />
                {g.name}
              </h2>
              {g.description && <p className="mb-4 text-sm text-muted">{g.description}</p>}
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((s) => (
                  <CatalogCard key={s.id} href={`/services/${s.slug}`} title={s.name} image={s.images[0]} icon={s.icon}>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                      <Price rials={s.priceRials} unit={unit} className="font-medium text-accent-text" />
                      <Duration min={s.durationMin} />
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
