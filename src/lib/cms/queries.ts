import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { DEFAULT_SETTINGS, socialLinkSchema, workingHoursSchema, type MenuLocationName, type SiteSettings } from "./schema";

export const SETTINGS_TAG = "cms:settings";
export const MENUS_TAG = "cms:menus";
export const SETTINGS_ID = "site";

// Admin edits clear these tags right away (updateTag). The time limit only covers
// changes made outside the app (seed, manual DB edits).
const REVALIDATE_SECONDS = 300;

export type PublicMenuItem = { id: string; label: string; href: string; openInNewTab: boolean };

/** Uncached read; JSON columns are re-validated so bad rows never reach the UI. */
export async function loadSiteSettings(): Promise<SiteSettings> {
  const row = await db.siteSetting.findUnique({ where: { id: SETTINGS_ID } });
  if (!row) return DEFAULT_SETTINGS;
  const hours = workingHoursSchema.safeParse(row.workingHours);
  const social = socialLinkSchema.array().safeParse(row.socialLinks);
  return {
    businessName: row.businessName,
    tagline: row.tagline,
    phone: row.phone,
    email: row.email,
    address: row.address,
    footerText: row.footerText,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    workingHours: hours.success ? hours.data : [],
    socialLinks: social.success ? social.data : [],
  };
}

export async function loadMenu(location: MenuLocationName): Promise<PublicMenuItem[]> {
  return db.menuItem.findMany({
    where: { location, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, label: true, href: true, openInNewTab: true },
  });
}

const cachedSettings = unstable_cache(loadSiteSettings, ["cms-settings"], { tags: [SETTINGS_TAG], revalidate: REVALIDATE_SECONDS });
const cachedMenu = unstable_cache(loadMenu, ["cms-menu"], { tags: [MENUS_TAG], revalidate: REVALIDATE_SECONDS });

/** Public site settings. Falls back to placeholders (uncached) if the DB is unreachable. */
export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    return await cachedSettings();
  } catch (error) {
    logger.error("site settings unavailable", { error });
    return DEFAULT_SETTINGS;
  }
}

/** Active items of one menu, in display order. */
export async function getMenu(location: MenuLocationName): Promise<PublicMenuItem[]> {
  try {
    return await cachedMenu(location);
  } catch (error) {
    logger.error("menu unavailable", { error, location });
    return [];
  }
}

/** All items (including inactive) for the admin editor, uncached. */
export async function listMenuItemsForAdmin() {
  return db.menuItem.findMany({
    orderBy: [{ location: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, location: true, label: true, href: true, isActive: true, openInNewTab: true },
  });
}
export type AdminMenuItem = Awaited<ReturnType<typeof listMenuItemsForAdmin>>[number];
