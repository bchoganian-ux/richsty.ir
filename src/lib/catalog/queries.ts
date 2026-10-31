import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { mediaUrl } from "@/lib/uploads/service";
import type { PriceUnitName } from "@/lib/money";

// Public catalog reads return prices as strings (BigInt is not JSON/RSC-safe everywhere).

const imageSelect = { orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }], select: { id: true, upload: { select: { path: true, thumbPath: true, alt: true, width: true, height: true, visibility: true } } } };
type ImageRow = { id: string; upload: { path: string; thumbPath: string | null; alt: string; width: number; height: number; visibility: string } };
export type PublicImage = { id: string; url: string; thumbUrl: string; alt: string; width: number; height: number };
const images = (rows: ImageRow[]): PublicImage[] =>
  rows
    .filter((r) => r.upload.visibility === "PUBLIC")
    .map((r) => ({ id: r.id, url: mediaUrl(r.upload.path)!, thumbUrl: mediaUrl(r.upload.thumbPath ?? r.upload.path)!, alt: r.upload.alt, width: r.upload.width, height: r.upload.height }));

async function safe<T>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    logger.error(`${what} unavailable`, { error });
    return fallback;
  }
}

export async function getPriceUnit(): Promise<PriceUnitName> {
  return safe("booking settings", async () => (await db.bookingSetting.findUnique({ where: { id: "booking" }, select: { priceDisplayUnit: true } }))?.priceDisplayUnit ?? "RIAL", "RIAL");
}

// ---- Public ----

const activeService = { isActive: true, OR: [{ categoryId: null }, { category: { isActive: true } }] };

/** Throws on DB errors (so a cache never stores an empty fallback); getServiceCatalog adds the fallback. */
export async function loadServiceCatalog() {
      const [categories, services] = await Promise.all([
        db.serviceCategory.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, description: true, icon: true } }),
        db.service.findMany({
          where: activeService,
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, description: true, priceRials: true, durationMin: true, categoryId: true, isFeatured: true, images: { ...imageSelect, take: 1 } },
        }),
      ]);
      return { categories, services: services.map((s) => ({ ...s, priceRials: s.priceRials.toString(), images: images(s.images) })) };
}
export const SERVICE_CATALOG_FALLBACK = { categories: [], services: [] };
export function getServiceCatalog(): ReturnType<typeof loadServiceCatalog> {
  return safe("service catalog", loadServiceCatalog, SERVICE_CATALOG_FALLBACK);
}
export type PublicServiceCatalog = Awaited<ReturnType<typeof getServiceCatalog>>;

export async function getPublicService(slug: string) {
  const s = await db.service.findFirst({
    where: { slug, ...activeService },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      priceRials: true,
      durationMin: true,
      isBookable: true,
      category: { select: { name: true, icon: true } },
      images: imageSelect,
      packages: { where: { package: { isActive: true } }, select: { package: { select: { slug: true, name: true } } } },
    },
  });
  return s && { ...s, priceRials: s.priceRials.toString(), images: images(s.images), packages: s.packages.map((p) => p.package) };
}

const pkgServices = { select: { service: { select: { name: true, slug: true, durationMin: true, isActive: true } } } };

export async function loadPublicPackages() {
  return (
        await db.package.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, description: true, priceRials: true, durationMin: true, services: pkgServices, images: { ...imageSelect, take: 1 } },
        })
      ).map((p) => ({ ...p, priceRials: p.priceRials.toString(), images: images(p.images), duration: p.durationMin ?? p.services.reduce((n, s) => n + s.service.durationMin, 0) }));
}
export function getPublicPackages() {
  return safe("packages", loadPublicPackages, []);
}

export async function getPublicPackage(slug: string) {
  const p = await db.package.findFirst({
    where: { slug, isActive: true },
    select: { id: true, slug: true, name: true, description: true, priceRials: true, durationMin: true, isBookable: true, services: pkgServices, images: imageSelect },
  });
  return p && { ...p, priceRials: p.priceRials.toString(), images: images(p.images), duration: p.durationMin ?? p.services.reduce((n, s) => n + s.service.durationMin, 0) };
}

const activeProduct = { isActive: true, OR: [{ categoryId: null }, { category: { isActive: true } }] };

export async function loadShopCatalog() {
      const [categories, products] = await Promise.all([
        db.productCategory.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, description: true } }),
        db.product.findMany({
          where: activeProduct,
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, priceRials: true, stock: true, categoryId: true, images: { ...imageSelect, take: 1 } },
        }),
      ]);
      return { categories, products: products.map((p) => ({ ...p, priceRials: p.priceRials.toString(), images: images(p.images) })) };
}
export const SHOP_CATALOG_FALLBACK = { categories: [], products: [] };
export function getShopCatalog(): ReturnType<typeof loadShopCatalog> {
  return safe("shop catalog", loadShopCatalog, SHOP_CATALOG_FALLBACK);
}

export async function getPublicProduct(slug: string) {
  const p = await db.product.findFirst({
    where: { slug, ...activeProduct },
    select: { id: true, slug: true, name: true, description: true, priceRials: true, stock: true, category: { select: { name: true } }, images: imageSelect },
  });
  return p && { ...p, priceRials: p.priceRials.toString(), images: images(p.images) };
}

export async function listPublicCatalogForSitemap() {
  const [services, packages, products] = await Promise.all([
    db.service.findMany({ where: activeService, select: { slug: true, updatedAt: true } }),
    db.package.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.product.findMany({ where: activeProduct, select: { slug: true, updatedAt: true } }),
  ]);
  return { services, packages, products };
}

// ---- Admin (uncached, everything) ----

export const listServiceCategoriesForAdmin = () => db.serviceCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { services: true } } } });
export const listServicesForAdmin = () =>
  db.service.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { category: { select: { name: true } }, _count: { select: { stylists: true, images: true } } } });
export const getServiceForAdmin = (id: string) =>
  db.service.findUnique({ where: { id }, include: { images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { upload: true } }, stylists: { select: { stylistId: true } } } });
export const listPackagesForAdmin = () =>
  db.package.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { services: { select: { service: { select: { name: true, durationMin: true } } } } } });
export const getPackageForAdmin = (id: string) =>
  db.package.findUnique({ where: { id }, include: { services: { select: { serviceId: true, service: { select: { durationMin: true } } } }, images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { upload: true } } } });
export const listProductCategoriesForAdmin = () => db.productCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { products: true } } } });
export const listProductsForAdmin = () => db.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { category: { select: { name: true } } } });
export const getProductForAdmin = (id: string) => db.product.findUnique({ where: { id }, include: { images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { upload: true } } } });
export const listStylistOptions = () => db.user.findMany({ where: { role: "STYLIST", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, status: true } });
export const listServiceOptions = () => db.service.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, durationMin: true, isActive: true } });
