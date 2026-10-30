import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { mediaUrl } from "@/lib/uploads/service";
import type { HomeSectionTypeName, PageKindName } from "./content-schema";

export const PAGES_TAG = "cms:pages";
export const HOME_TAG = "cms:home";
export const TEAM_TAG = "cms:team";
export const BADGES_TAG = "cms:badges";
const REVALIDATE_SECONDS = 300;

async function safe<T>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    logger.error(`${what} unavailable`, { error });
    return fallback;
  }
}

// ---- Public (cached; only published/active rows; only public fields) ----

export type PublicPage = { slug: string; title: string; body: string; kind: PageKindName; seoTitle: string | null; seoDescription: string | null };

const cachedPage = unstable_cache(
  (slug: string): Promise<PublicPage | null> =>
    db.page.findFirst({ where: { slug, isPublished: true }, select: { slug: true, title: true, body: true, kind: true, seoTitle: true, seoDescription: true } }),
  ["cms-page"],
  { tags: [PAGES_TAG], revalidate: REVALIDATE_SECONDS },
);
/** Published page by slug, or null (missing, draft or DB error). */
export const getPublishedPage = (slug: string) => safe("page", () => cachedPage(slug), null);

const cachedLegal = unstable_cache(
  () => db.page.findMany({ where: { kind: "LEGAL", isPublished: true }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }], select: { slug: true, title: true } }),
  ["cms-legal-links"],
  { tags: [PAGES_TAG], revalidate: REVALIDATE_SECONDS },
);
export const getLegalLinks = () => safe("legal links", cachedLegal, []);

export type PublicHomeSection = { id: string; type: HomeSectionTypeName; title: string; subtitle: string | null; body: string | null; ctaLabel: string | null; ctaHref: string | null };
const cachedHome = unstable_cache(
  (): Promise<PublicHomeSection[]> =>
    db.homeSection.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, type: true, title: true, subtitle: true, body: true, ctaLabel: true, ctaHref: true },
    }),
  ["cms-home"],
  { tags: [HOME_TAG], revalidate: REVALIDATE_SECONDS },
);
export const getHomeSections = () => safe("home sections", cachedHome, []);

export type PublicTeamMember = { id: string; displayName: string; title: string | null; bio: string | null; specialties: string[]; photo: { url: string; thumbUrl: string; alt: string; width: number; height: number } | null };
const cachedTeam = unstable_cache(
  async (): Promise<PublicTeamMember[]> => {
    // Explicit select: never phone, email or the linked account.
    const rows = await db.teamMember.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, displayName: true, title: true, bio: true, specialties: true, photo: { select: { path: true, thumbPath: true, alt: true, width: true, height: true, visibility: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      displayName: r.displayName,
      title: r.title,
      bio: r.bio,
      specialties: Array.isArray(r.specialties) ? r.specialties.filter((s): s is string => typeof s === "string") : [],
      photo:
        r.photo && r.photo.visibility === "PUBLIC"
          ? { url: mediaUrl(r.photo.path)!, thumbUrl: mediaUrl(r.photo.thumbPath ?? r.photo.path)!, alt: r.photo.alt, width: r.photo.width, height: r.photo.height }
          : null,
    }));
  },
  ["cms-team"],
  { tags: [TEAM_TAG], revalidate: REVALIDATE_SECONDS },
);
export const getPublishedTeam = () => safe("team", cachedTeam, []);

export type PublicBadge = { id: string; title: string; linkUrl: string | null; imageUrl: string; alt: string };
const cachedBadges = unstable_cache(
  async (): Promise<PublicBadge[]> => {
    const rows = await db.trustBadge.findMany({
      where: { isPublished: true, image: { visibility: "PUBLIC" } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true, linkUrl: true, image: { select: { thumbPath: true, path: true, alt: true } } },
    });
    return rows.map((r) => ({ id: r.id, title: r.title, linkUrl: r.linkUrl, imageUrl: mediaUrl(r.image.thumbPath ?? r.image.path)!, alt: r.image.alt }));
  },
  ["cms-badges"],
  { tags: [BADGES_TAG], revalidate: REVALIDATE_SECONDS },
);
export const getPublishedBadges = () => safe("badges", cachedBadges, []);

/** Uncached, for the sitemap. */
export function listPublishedPagesForSitemap() {
  return db.page.findMany({ where: { isPublished: true }, select: { slug: true, kind: true, updatedAt: true } });
}

// ---- Admin (uncached, all rows) ----

export const listPagesForAdmin = () =>
  db.page.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { title: "asc" }], select: { id: true, slug: true, title: true, kind: true, isPublished: true, updatedAt: true } });
export const getPageForAdmin = (id: string) => db.page.findUnique({ where: { id } });
export const listHomeSectionsForAdmin = () => db.homeSection.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
export const listTeamForAdmin = () =>
  db.teamMember.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { photo: { select: { thumbPath: true, path: true, alt: true } } } });
export type AdminTeamMember = Awaited<ReturnType<typeof listTeamForAdmin>>[number];
export const listStylistsForAdmin = () =>
  db.user.findMany({ where: { role: "STYLIST", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } });
export const listBadgesForAdmin = () =>
  db.trustBadge.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { image: { select: { thumbPath: true, path: true, alt: true } } } });
export type AdminBadge = Awaited<ReturnType<typeof listBadgesForAdmin>>[number];
export const listContactMessagesForAdmin = () =>
  db.contactMessage.findMany({ orderBy: [{ handled: "asc" }, { createdAt: "desc" }], take: 200, select: { id: true, name: true, phone: true, message: true, handled: true, createdAt: true } });
