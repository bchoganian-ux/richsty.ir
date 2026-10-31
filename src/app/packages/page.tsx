import type { Metadata } from "next";
import { getPriceUnit } from "@/lib/catalog/queries";
import { cachedPublicPackages } from "@/lib/public-cache";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { CatalogCard, Duration, EmptyCatalog, Price } from "@/components/catalog/catalog-ui";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "پکیج‌ها", description: "پکیج‌های ترکیبی خدمات با یک قیمت.", path: "/packages" });
}

export default async function PackagesPage() {
  const [pkgs, unit] = await Promise.all([cachedPublicPackages(), getPriceUnit()]);
  return (
    <PageShell title="پکیج‌ها" lead="چند خدمت با هم، با یک قیمت." wide>
      {pkgs.length === 0 ? (
        <EmptyCatalog text="هنوز پکیجی معرفی نشده است." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pkgs.map((p) => (
            <CatalogCard key={p.id} href={`/packages/${p.slug}`} title={p.name} image={p.images[0]} headingLevel="h2">
              <p className="text-sm text-muted">{p.services.map((s) => s.service.name).join("، ")}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <Price rials={p.priceRials} unit={unit} className="font-medium text-accent-text" />
                <Duration min={p.duration} />
              </div>
            </CatalogCard>
          ))}
        </div>
      )}
    </PageShell>
  );
}
