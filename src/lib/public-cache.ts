import "server-only";
import { unstable_cache } from "next/cache";
import { logger } from "@/lib/logger";
import { getPublicPackage, getPublicProduct, getPublicService, loadPublicPackages, loadServiceCatalog, loadShopCatalog, SERVICE_CATALOG_FALLBACK, SHOP_CATALOG_FALLBACK } from "@/lib/catalog/queries";
import { getPublicPost, listBlogCategories, listBlogTags, listPublicPosts } from "@/lib/blog/service";
import { getPublicPortfolioItem, listPortfolioCategories, loadPublicPortfolio } from "@/lib/portfolio/queries";

// Cached public reads for the public pages. Every admin/customer action that changes the data clears the tag
// (updateTag in the actions' refresh()), so edits show at once; the time limit only covers changes made outside
// the app. Loaders throw on DB errors, so an error is never cached; the fallback is applied outside the cache.
// unstable_cache stores JSON: Dates come back as strings and are revived below.

export const CATALOG_TAG = "pub:catalog";
export const BLOG_TAG = "pub:blog";
export const PORTFOLIO_TAG = "pub:portfolio";

const LONG = 300;
const SHORT = 60; // portfolio: consent can be withdrawn at any time (actions clear the tag immediately anyway)

async function fallback<T>(what: string, fn: () => Promise<T>, value: T): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    logger.error(`${what} unavailable`, { error });
    return value;
  }
}
const date = (v: Date | string | null | undefined) => (v == null ? null : new Date(v));

// ---- Catalog ----
const serviceCatalog = unstable_cache(loadServiceCatalog, ["pub-service-catalog"], { tags: [CATALOG_TAG], revalidate: LONG });
const packages = unstable_cache(loadPublicPackages, ["pub-packages"], { tags: [CATALOG_TAG], revalidate: LONG });
const shopCatalog = unstable_cache(loadShopCatalog, ["pub-shop-catalog"], { tags: [CATALOG_TAG], revalidate: LONG });
export const cachedServiceCatalog = () => fallback("service catalog", serviceCatalog, SERVICE_CATALOG_FALLBACK as Awaited<ReturnType<typeof loadServiceCatalog>>);
export const cachedPublicPackages = () => fallback("packages", packages, []);
export const cachedShopCatalog = () => fallback("shop catalog", shopCatalog, SHOP_CATALOG_FALLBACK as Awaited<ReturnType<typeof loadShopCatalog>>);
export const cachedPublicService = unstable_cache(getPublicService, ["pub-service"], { tags: [CATALOG_TAG], revalidate: LONG });
export const cachedPublicPackage = unstable_cache(getPublicPackage, ["pub-package"], { tags: [CATALOG_TAG], revalidate: LONG });
export const cachedPublicProduct = unstable_cache(getPublicProduct, ["pub-product"], { tags: [CATALOG_TAG], revalidate: LONG });

// ---- Blog ----
const posts = unstable_cache(listPublicPosts, ["pub-posts"], { tags: [BLOG_TAG], revalidate: LONG });
export async function cachedPublicPosts(q: Parameters<typeof listPublicPosts>[0]) {
  const r = await posts(q);
  return { ...r, posts: r.posts.map((p) => ({ ...p, publishedAt: date(p.publishedAt) })) };
}
const post = unstable_cache(getPublicPost, ["pub-post"], { tags: [BLOG_TAG], revalidate: LONG });
export async function cachedPublicPost(slug: string) {
  const p = await post(slug);
  return p && { ...p, publishedAt: date(p.publishedAt), updatedAt: new Date(p.updatedAt) };
}
export const cachedBlogCategories = unstable_cache(listBlogCategories, ["pub-blog-categories"], { tags: [BLOG_TAG], revalidate: LONG });
export const cachedBlogTags = unstable_cache(listBlogTags, ["pub-blog-tags"], { tags: [BLOG_TAG], revalidate: LONG });

// ---- Portfolio ----
const portfolio = unstable_cache(loadPublicPortfolio, ["pub-portfolio"], { tags: [PORTFOLIO_TAG], revalidate: SHORT });
export async function cachedPublicPortfolio(opts: Parameters<typeof loadPublicPortfolio>[0] = {}) {
  const r = await fallback("portfolio", () => portfolio(opts), { total: 0, items: [], pages: 1 });
  return { ...r, items: r.items.map((i) => ({ ...i, completedAt: new Date(i.completedAt) })) };
}
const portfolioItem = unstable_cache(getPublicPortfolioItem, ["pub-portfolio-item"], { tags: [PORTFOLIO_TAG], revalidate: SHORT });
export async function cachedPortfolioItem(id: string) {
  const i = await portfolioItem(id);
  return i && { ...i, completedAt: new Date(i.completedAt) };
}
export const cachedPortfolioCategories = unstable_cache(listPortfolioCategories, ["pub-portfolio-categories"], { tags: [PORTFOLIO_TAG], revalidate: SHORT });
