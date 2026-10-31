import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { mediaUrl } from "@/lib/uploads/service";
import { publishBlocker } from "./service";

// Public payload: ONLY these fields. No customer, booking, consent or private upload data, ever.
export type PublicPortfolioItem = {
  id: string;
  serviceName: string;
  category: { id: string; name: string } | null;
  completedAt: Date;
  description: string | null;
  stylistName: string | null; // public team name only (published team member), else null
  before: { url: string; thumbUrl: string; alt: string; width: number; height: number };
  after: { url: string; thumbUrl: string; alt: string; width: number; height: number };
};

const publicSelect = {
  id: true,
  serviceName: true,
  completedAt: true,
  description: true,
  category: { select: { id: true, name: true } },
  stylist: { select: { teamMember: { select: { displayName: true, isPublished: true } } } },
  publicBefore: { select: { path: true, thumbPath: true, alt: true, width: true, height: true, visibility: true } },
  publicAfter: { select: { path: true, thumbPath: true, alt: true, width: true, height: true, visibility: true } },
} as const;

type Row = {
  id: string;
  serviceName: string;
  completedAt: Date;
  description: string | null;
  category: { id: string; name: string } | null;
  stylist: { teamMember: { displayName: string; isPublished: boolean } | null } | null;
  publicBefore: { path: string; thumbPath: string | null; alt: string; width: number; height: number; visibility: string } | null;
  publicAfter: { path: string; thumbPath: string | null; alt: string; width: number; height: number; visibility: string } | null;
};

function toPublic(r: Row): PublicPortfolioItem | null {
  if (!r.publicBefore || !r.publicAfter || r.publicBefore.visibility !== "PUBLIC" || r.publicAfter.visibility !== "PUBLIC") return null;
  const img = (u: NonNullable<Row["publicBefore"]>) => ({ url: mediaUrl(u.path)!, thumbUrl: mediaUrl(u.thumbPath ?? u.path)!, alt: u.alt, width: u.width, height: u.height });
  return {
    id: r.id,
    serviceName: r.serviceName,
    category: r.category,
    completedAt: r.completedAt,
    description: r.description,
    stylistName: r.stylist?.teamMember?.isPublished ? r.stylist.teamMember.displayName : null,
    before: img(r.publicBefore),
    after: img(r.publicAfter),
  };
}

const PUBLISHED = { status: "PUBLISHED" as const, publicBeforeId: { not: null }, publicAfterId: { not: null } };
export const PORTFOLIO_PAGE_SIZE = 12;

/** Throws on DB errors (cache-safe); listPublicPortfolio adds the empty fallback. */
export async function loadPublicPortfolio(opts: { categoryId?: string; page?: number; take?: number } = {}) {
    const where = { ...PUBLISHED, ...(opts.categoryId ? { categoryId: opts.categoryId } : {}) };
    const take = opts.take ?? PORTFOLIO_PAGE_SIZE;
    const page = opts.page ?? 1;
    const [total, rows] = await Promise.all([
      db.portfolioEntry.count({ where }),
      db.portfolioEntry.findMany({ where, orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }], skip: (page - 1) * take, take, select: publicSelect }),
    ]);
    return { total, items: rows.map(toPublic).filter((x): x is PublicPortfolioItem => !!x), pages: Math.max(1, Math.ceil(total / take)) };
}

export async function listPublicPortfolio(opts: { categoryId?: string; page?: number; take?: number } = {}) {
  try {
    return await loadPublicPortfolio(opts);
  } catch (error) {
    logger.error("portfolio unavailable", { error });
    return { total: 0, items: [], pages: 1 };
  }
}

/** Published entries for the sitemap (only those whose public copies are actually served). */
export async function listPublishedPortfolioForSitemap() {
  return db.portfolioEntry.findMany({
    where: { ...PUBLISHED, publicBefore: { visibility: "PUBLIC" }, publicAfter: { visibility: "PUBLIC" } },
    orderBy: { publishedAt: "desc" },
    take: 5000,
    select: { id: true, updatedAt: true },
  });
}

export async function getPublicPortfolioItem(id: string) {
  const r = await db.portfolioEntry.findFirst({ where: { id, ...PUBLISHED }, select: publicSelect });
  return r ? toPublic(r) : null;
}

/** Categories that have published entries (for the filter). */
export function listPortfolioCategories() {
  return db.serviceCategory.findMany({ where: { portfolio: { some: PUBLISHED } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
}

// ---- Admin ----

export async function listPortfolioForAdmin(filter: { status?: string; categoryId?: string }) {
  const rows = await db.portfolioEntry.findMany({
    where: {
      ...(filter.status && ["DRAFT", "PUBLISHED", "UNPUBLISHED", "WITHDRAWN"].includes(filter.status) ? { status: filter.status as "DRAFT" } : {}),
      ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
    },
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      category: { select: { name: true } },
      stylist: { select: { name: true } },
      consent: { select: { scope: true, withdrawnAt: true } },
    },
  });
  return Promise.all(rows.map(async (r) => ({ ...r, blocker: r.status === "PUBLISHED" ? null : await publishBlocker(r) })));
}
