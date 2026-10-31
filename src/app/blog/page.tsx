import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { cachedBlogCategories, cachedBlogTags, cachedPublicPosts } from "@/lib/public-cache";
import { pageMetadata, pagedPath } from "@/lib/seo";
import { cn } from "@/lib/cn";
import { PageShell } from "@/components/content/page-shell";
import { Pagination } from "@/components/admin/pagination";
import { PostCard } from "@/components/blog/post-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ category?: string; tag?: string; q?: string; page?: string }> }): Promise<Metadata> {
  const sp = await searchParams;
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse(sp.page);
  // Search results are not indexed; filtered lists point to the plain (paged) list.
  return pageMetadata({ title: "وبلاگ", description: "مطالب آموزشی درباره مراقبت از مو و پوست.", path: pagedPath("/blog", page), noindex: !!sp.q?.trim() });
}

const slugOk = (s?: string) => (s && /^[a-z0-9-]{2,80}$/.test(s) ? s : undefined);

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ category?: string; tag?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse(sp.page);
  const q = { category: slugOk(sp.category), tag: slugOk(sp.tag), search: sp.q?.trim().slice(0, 80) || undefined, page };
  const [{ posts, pages }, categories, tags] = await Promise.all([cachedPublicPosts(q), cachedBlogCategories(), cachedBlogTags()]);
  const link = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ category: q.category, tag: q.tag, q: q.search, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/blog${p.size ? `?${p}` : ""}`;
  };
  return (
    <PageShell title="وبلاگ" wide>
      <div className="space-y-6">
        <form method="get" action="/blog" role="search" className="flex max-w-md gap-2" data-testid="blog-search">
          {q.category && <input type="hidden" name="category" value={q.category} />}
          <label htmlFor="blog-q" className="sr-only">
            جستجو در عنوان مطالب
          </label>
          <input id="blog-q" name="q" defaultValue={q.search} maxLength={80} placeholder="جستجو در عنوان مطالب" className="h-10 flex-1 rounded-xl border border-border bg-surface px-3 text-sm" />
          <Button type="submit" size="sm" variant="secondary">
            جستجو
          </Button>
        </form>
        {(categories.length > 0 || tags.length > 0) && (
          <nav aria-label="دسته‌ها و برچسب‌ها" className="flex flex-wrap gap-2 text-sm">
            <Link href="/blog" className={cn("rounded-full border px-3 py-1", !q.category && !q.tag ? "border-accent bg-accent text-accent-fg" : "border-border")}>
              همه
            </Link>
            {categories.map((c) => (
              <Link key={c.id} href={link({ category: c.slug, tag: undefined, page: undefined })} className={cn("rounded-full border px-3 py-1", q.category === c.slug ? "border-accent bg-accent text-accent-fg" : "border-border")}>
                {c.name}
              </Link>
            ))}
            {tags.map((t) => (
              <Link key={t.id} href={link({ tag: t.slug, page: undefined })} className={cn("rounded-full border px-3 py-1", q.tag === t.slug ? "border-accent bg-accent text-accent-fg" : "border-border text-muted")}>
                #{t.name}
              </Link>
            ))}
          </nav>
        )}
        {posts.length === 0 ? (
          <Card className="text-center text-muted" data-testid="blog-empty">
            مطلبی پیدا نشد.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="post-grid">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}
        <Pagination page={page} pages={pages} base="/blog" params={{ category: q.category, tag: q.tag, q: q.search }} />
      </div>
    </PageShell>
  );
}
