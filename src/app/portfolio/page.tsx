import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { cachedPortfolioCategories, cachedPublicPortfolio } from "@/lib/public-cache";
import { pageMetadata, pagedPath } from "@/lib/seo";
import { formatJalaliDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { PageShell } from "@/components/content/page-shell";
import { Pagination } from "@/components/admin/pagination";
import { Card } from "@/components/ui/card";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ category?: string; page?: string }> }): Promise<Metadata> {
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse((await searchParams).page);
  return pageMetadata({ title: "نمونه‌کارها", description: "نمونه‌کارهای قبل و بعد، فقط با اجازه مشتری‌ها.", path: pagedPath("/portfolio", page) });
}

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ category?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse(sp.page);
  const categoryId = sp.category && /^[a-z0-9]{1,40}$/.test(sp.category) ? sp.category : undefined;
  const [{ items, pages }, categories] = await Promise.all([cachedPublicPortfolio({ categoryId, page }), cachedPortfolioCategories()]);
  const chip = (id: string | undefined, label: string) => (
    <Link key={id ?? "all"} href={id ? `/portfolio?category=${id}` : "/portfolio"} aria-current={categoryId === id ? "page" : undefined} className={cn("rounded-full border px-3 py-1 text-sm", categoryId === id ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface hover:bg-surface-2")}>
      {label}
    </Link>
  );
  return (
    <PageShell title="نمونه‌کارها" lead="همه عکس‌ها با اجازه مشتری منتشر شده‌اند." wide>
      {categories.length > 0 && (
        <nav aria-label="دسته‌ها" className="mb-6 flex flex-wrap gap-2" data-testid="portfolio-filter">
          {chip(undefined, "همه")}
          {categories.map((c) => chip(c.id, c.name))}
        </nav>
      )}
      {items.length === 0 ? (
        <Card className="text-center text-muted" data-testid="portfolio-empty">
          نمونه‌کاری برای نمایش وجود ندارد.
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="portfolio-grid">
          {items.map((it) => (
            <li key={it.id}>
              <Link href={`/portfolio/${it.id}`} className="group block" data-testid="portfolio-card">
                <Card className="overflow-hidden p-0 transition-colors group-hover:border-accent">
                  <div className="grid grid-cols-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- our own public WebP thumbnail */}
                    <img src={it.before.thumbUrl} alt={it.before.alt} loading="lazy" width={200} height={200} className="aspect-square w-full object-cover" />
                    {/* eslint-disable-next-line @next/next/no-img-element -- our own public WebP thumbnail */}
                    <img src={it.after.thumbUrl} alt={it.after.alt} loading="lazy" width={200} height={200} className="aspect-square w-full object-cover" />
                  </div>
                  <div className="p-4">
                    <h2 className="font-bold">{it.serviceName}</h2>
                    <p className="text-xs text-muted">
                      {it.category?.name && `${it.category.name} · `}
                      {formatJalaliDateTime(it.completedAt).split("،")[0]}
                    </p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pages={pages} base="/portfolio" params={{ category: categoryId }} />
    </PageShell>
  );
}
