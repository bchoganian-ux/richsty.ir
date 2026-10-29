import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MAX_MENU_ITEMS, type MenuItemInput, type SiteSettingsInput } from "./schema";
import { SETTINGS_ID } from "./queries";

// Business rules for CMS writes. Callers must have checked the role already.

export class CmsError extends Error {}

type Actor = { id: string; ip?: string | null };

export async function saveSiteSettings(input: SiteSettingsInput, actor: Actor) {
  const before = await db.siteSetting.findUnique({ where: { id: SETTINGS_ID } });
  const data = { ...input, updatedById: actor.id };
  await db.siteSetting.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID, ...data }, update: data });
  const changed = before
    ? (Object.keys(input) as (keyof SiteSettingsInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(input[k]))
    : Object.keys(input);
  await audit({ action: "cms.settings_updated", actorId: actor.id, targetType: "SiteSetting", targetId: SETTINGS_ID, ip: actor.ip, meta: { changed } });
}

export async function createMenuItem(input: MenuItemInput, actor: Actor) {
  const count = await db.menuItem.count({ where: { location: input.location } });
  if (count >= MAX_MENU_ITEMS) throw new CmsError(`حداکثر ${MAX_MENU_ITEMS} لینک در هر منو مجاز است.`);
  const last = await db.menuItem.findFirst({ where: { location: input.location }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  const item = await db.menuItem.create({ data: { ...input, sortOrder: (last?.sortOrder ?? -1) + 1 } });
  await audit({ action: "cms.menu_created", actorId: actor.id, targetType: "MenuItem", targetId: item.id, ip: actor.ip, meta: { location: item.location, label: item.label, href: item.href } });
  return item;
}

export async function updateMenuItem(id: string, input: MenuItemInput, actor: Actor) {
  const before = await db.menuItem.findUnique({ where: { id } });
  if (!before) throw new CmsError("این لینک پیدا نشد.");
  // Moving between menus puts the item at the end of the target menu.
  let sortOrder = before.sortOrder;
  if (before.location !== input.location) {
    const last = await db.menuItem.findFirst({ where: { location: input.location }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    sortOrder = (last?.sortOrder ?? -1) + 1;
  }
  const item = await db.menuItem.update({ where: { id }, data: { ...input, sortOrder } });
  await audit({
    action: "cms.menu_updated",
    actorId: actor.id,
    targetType: "MenuItem",
    targetId: id,
    ip: actor.ip,
    meta: { from: { label: before.label, href: before.href, isActive: before.isActive, location: before.location }, to: input },
  });
  return item;
}

export async function deleteMenuItem(id: string, actor: Actor) {
  const before = await db.menuItem.findUnique({ where: { id } });
  if (!before) return;
  await db.menuItem.delete({ where: { id } });
  await audit({ action: "cms.menu_deleted", actorId: actor.id, targetType: "MenuItem", targetId: id, ip: actor.ip, meta: { location: before.location, label: before.label, href: before.href } });
}

/** Swap an item with its neighbour in the same menu. */
export async function moveMenuItem(id: string, direction: "up" | "down", actor: Actor) {
  await db.$transaction(async (tx) => {
    const item = await tx.menuItem.findUnique({ where: { id } });
    if (!item) return;
    // Normalize order first so equal sortOrder values cannot block a move.
    const siblings = await tx.menuItem.findMany({ where: { location: item.location }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const ids = siblings.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (const [order, sid] of ids.entries()) await tx.menuItem.update({ where: { id: sid }, data: { sortOrder: order } });
  });
  await audit({ action: "cms.menu_reordered", actorId: actor.id, targetType: "MenuItem", targetId: id, ip: actor.ip, meta: { direction } });
}
