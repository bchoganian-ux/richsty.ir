import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteUploadIfUnused, saveImageUpload } from "@/lib/uploads/service";
import { CmsError } from "./service";
import {
  MAX_BADGES,
  MAX_HOME_SECTIONS,
  MAX_TEAM_MEMBERS,
  type BadgeInput,
  type ContactInput,
  type HomeSectionInput,
  type PageInput,
  type TeamMemberInput,
} from "./content-schema";

// Business rules for Phase 2B content. Admin callers must have checked the role already.

type Actor = { id: string; ip?: string | null };
type Direction = "up" | "down";
type Orderable = "homeSection" | "teamMember" | "trustBadge";
type ImageInput = { file: File; alt: string };

/** Swap a row with its neighbour (after normalizing sortOrder to 0..n-1). */
async function move(model: Orderable, id: string, direction: Direction) {
  return db.$transaction(async (tx) => {
    const delegate = tx[model] as unknown as {
      findMany(a: object): Promise<{ id: string }[]>;
      update(a: { where: { id: string }; data: { sortOrder: number } }): Promise<unknown>;
    };
    const ids = (await delegate.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } })).map((r) => r.id);
    const i = ids.indexOf(id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return false;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (const [order, rid] of ids.entries()) await delegate.update({ where: { id: rid }, data: { sortOrder: order } });
    return true;
  });
}

async function nextOrder(model: Orderable) {
  const delegate = db[model] as unknown as { aggregate(a: object): Promise<{ _max: { sortOrder: number | null } }> };
  const r = await delegate.aggregate({ _max: { sortOrder: true } });
  return (r._max.sortOrder ?? -1) + 1;
}

const isSystemKind = (kind: string) => kind === "ABOUT" || kind === "CONTACT";

// ---- Pages ----

export async function createPage(input: Pick<PageInput, "title" | "slug" | "kind">, actor: Actor) {
  if (await db.page.findUnique({ where: { slug: input.slug }, select: { id: true } })) throw new CmsError("صفحه‌ای با این نامک وجود دارد.");
  const page = await db.page.create({ data: { ...input, body: "", isPublished: false, updatedById: actor.id } });
  await audit({ action: "cms.page_created", actorId: actor.id, targetType: "Page", targetId: page.id, ip: actor.ip, meta: { slug: page.slug, kind: page.kind } });
  return page;
}

/** For system pages (ABOUT/CONTACT) slug and kind always stay as they are. */
export async function updatePage(id: string, input: Omit<PageInput, "slug" | "kind"> & Partial<Pick<PageInput, "slug" | "kind">>, actor: Actor) {
  const before = await db.page.findUnique({ where: { id } });
  if (!before) throw new CmsError("این صفحه پیدا نشد.");
  const data = { ...input, updatedById: actor.id, ...(isSystemKind(before.kind) ? { slug: before.slug, kind: before.kind } : {}) };
  if (data.slug && data.slug !== before.slug && (await db.page.findUnique({ where: { slug: data.slug }, select: { id: true } })))
    throw new CmsError("صفحه‌ای با این نامک وجود دارد.");
  const page = await db.page.update({ where: { id }, data });
  await audit({
    action: "cms.page_updated",
    actorId: actor.id,
    targetType: "Page",
    targetId: id,
    ip: actor.ip,
    meta: { slug: page.slug, published: { from: before.isPublished, to: page.isPublished }, bodyChanged: before.body !== page.body },
  });
  return page;
}

export async function deletePage(id: string, actor: Actor) {
  const before = await db.page.findUnique({ where: { id } });
  if (!before) return;
  if (isSystemKind(before.kind)) throw new CmsError("صفحه‌های سیستمی حذف نمی‌شوند؛ می‌توانید آن را منتشرنشده کنید.");
  await db.page.delete({ where: { id } });
  await audit({ action: "cms.page_deleted", actorId: actor.id, targetType: "Page", targetId: id, ip: actor.ip, meta: { slug: before.slug, title: before.title } });
}

// ---- Home sections ----

export async function createHomeSection(input: HomeSectionInput, actor: Actor) {
  if ((await db.homeSection.count()) >= MAX_HOME_SECTIONS) throw new CmsError(`حداکثر ${MAX_HOME_SECTIONS} بخش مجاز است.`);
  const s = await db.homeSection.create({ data: { ...input, sortOrder: await nextOrder("homeSection") } });
  await audit({ action: "cms.home_section_created", actorId: actor.id, targetType: "HomeSection", targetId: s.id, ip: actor.ip, meta: { type: s.type, title: s.title } });
  return s;
}

export async function updateHomeSection(id: string, input: HomeSectionInput, actor: Actor) {
  const before = await db.homeSection.findUnique({ where: { id } });
  if (!before) throw new CmsError("این بخش پیدا نشد.");
  const s = await db.homeSection.update({ where: { id }, data: input });
  await audit({
    action: "cms.home_section_updated",
    actorId: actor.id,
    targetType: "HomeSection",
    targetId: id,
    ip: actor.ip,
    meta: { type: s.type, isActive: { from: before.isActive, to: s.isActive } },
  });
  return s;
}

export async function deleteHomeSection(id: string, actor: Actor) {
  const before = await db.homeSection.findUnique({ where: { id } });
  if (!before) return;
  await db.homeSection.delete({ where: { id } });
  await audit({ action: "cms.home_section_deleted", actorId: actor.id, targetType: "HomeSection", targetId: id, ip: actor.ip, meta: { type: before.type, title: before.title } });
}

export async function moveHomeSection(id: string, direction: Direction, actor: Actor) {
  if (await move("homeSection", id, direction))
    await audit({ action: "cms.home_section_reordered", actorId: actor.id, targetType: "HomeSection", targetId: id, ip: actor.ip, meta: { direction } });
}

// ---- Team ----

async function checkLinkedUser(userId: string | null, memberId?: string) {
  if (!userId) return;
  const u = await db.user.findFirst({ where: { id: userId, role: "STYLIST", deletedAt: null }, select: { id: true } });
  if (!u) throw new CmsError("کاربر انتخاب‌شده آرایشگر نیست.");
  const taken = await db.teamMember.findFirst({ where: { userId, ...(memberId ? { NOT: { id: memberId } } : {}) }, select: { id: true } });
  if (taken) throw new CmsError("این آرایشگر قبلاً به عضو دیگری از تیم وصل شده است.");
}

export async function createTeamMember(input: TeamMemberInput, photo: ImageInput | null, actor: Actor) {
  if ((await db.teamMember.count()) >= MAX_TEAM_MEMBERS) throw new CmsError(`حداکثر ${MAX_TEAM_MEMBERS} عضو مجاز است.`);
  await checkLinkedUser(input.userId);
  const upload = photo ? await saveImageUpload(photo.file, photo.alt, actor) : null;
  const m = await db.teamMember.create({ data: { ...input, photoId: upload?.id ?? null, sortOrder: await nextOrder("teamMember") } });
  await audit({ action: "cms.team_created", actorId: actor.id, targetType: "TeamMember", targetId: m.id, ip: actor.ip, meta: { displayName: m.displayName, isPublished: m.isPublished } });
  return m;
}

/** A new `photo` replaces the old one; `removePhoto` clears it; `photoAlt` updates the current photo's alt text. */
export async function updateTeamMember(
  id: string,
  input: TeamMemberInput,
  opts: { photo: ImageInput | null; removePhoto: boolean; photoAlt: string | null },
  actor: Actor,
) {
  const before = await db.teamMember.findUnique({ where: { id } });
  if (!before) throw new CmsError("این عضو پیدا نشد.");
  await checkLinkedUser(input.userId, id);
  let photoId = before.photoId;
  if (opts.photo) photoId = (await saveImageUpload(opts.photo.file, opts.photo.alt, actor)).id;
  else if (opts.removePhoto) photoId = null;
  else if (photoId && opts.photoAlt) await db.upload.update({ where: { id: photoId }, data: { alt: opts.photoAlt } });
  const m = await db.teamMember.update({ where: { id }, data: { ...input, photoId } });
  if (before.photoId !== photoId) await deleteUploadIfUnused(before.photoId, actor);
  await audit({
    action: "cms.team_updated",
    actorId: actor.id,
    targetType: "TeamMember",
    targetId: id,
    ip: actor.ip,
    meta: { displayName: m.displayName, isPublished: { from: before.isPublished, to: m.isPublished }, photoChanged: before.photoId !== photoId },
  });
  return m;
}

export async function deleteTeamMember(id: string, actor: Actor) {
  const before = await db.teamMember.findUnique({ where: { id } });
  if (!before) return;
  await db.teamMember.delete({ where: { id } });
  await deleteUploadIfUnused(before.photoId, actor);
  await audit({ action: "cms.team_deleted", actorId: actor.id, targetType: "TeamMember", targetId: id, ip: actor.ip, meta: { displayName: before.displayName } });
}

export async function moveTeamMember(id: string, direction: Direction, actor: Actor) {
  if (await move("teamMember", id, direction))
    await audit({ action: "cms.team_reordered", actorId: actor.id, targetType: "TeamMember", targetId: id, ip: actor.ip, meta: { direction } });
}

// ---- Trust badges ----

export async function createBadge(input: BadgeInput, image: ImageInput, actor: Actor) {
  if ((await db.trustBadge.count()) >= MAX_BADGES) throw new CmsError(`حداکثر ${MAX_BADGES} نماد مجاز است.`);
  const upload = await saveImageUpload(image.file, image.alt, actor);
  const b = await db.trustBadge.create({ data: { ...input, imageId: upload.id, sortOrder: await nextOrder("trustBadge") } });
  await audit({ action: "cms.badge_created", actorId: actor.id, targetType: "TrustBadge", targetId: b.id, ip: actor.ip, meta: { title: b.title, isPublished: b.isPublished } });
  return b;
}

export async function updateBadge(id: string, input: BadgeInput, opts: { image: ImageInput | null; imageAlt: string | null }, actor: Actor) {
  const before = await db.trustBadge.findUnique({ where: { id } });
  if (!before) throw new CmsError("این نماد پیدا نشد.");
  let imageId = before.imageId;
  if (opts.image) imageId = (await saveImageUpload(opts.image.file, opts.image.alt, actor)).id;
  else if (opts.imageAlt) await db.upload.update({ where: { id: imageId }, data: { alt: opts.imageAlt } });
  const b = await db.trustBadge.update({ where: { id }, data: { ...input, imageId } });
  if (before.imageId !== imageId) await deleteUploadIfUnused(before.imageId, actor);
  await audit({
    action: "cms.badge_updated",
    actorId: actor.id,
    targetType: "TrustBadge",
    targetId: id,
    ip: actor.ip,
    meta: { title: b.title, linkUrl: b.linkUrl, isPublished: { from: before.isPublished, to: b.isPublished }, imageChanged: before.imageId !== imageId },
  });
  return b;
}

export async function deleteBadge(id: string, actor: Actor) {
  const before = await db.trustBadge.findUnique({ where: { id } });
  if (!before) return;
  await db.trustBadge.delete({ where: { id } });
  await deleteUploadIfUnused(before.imageId, actor);
  await audit({ action: "cms.badge_deleted", actorId: actor.id, targetType: "TrustBadge", targetId: id, ip: actor.ip, meta: { title: before.title } });
}

export async function moveBadge(id: string, direction: Direction, actor: Actor) {
  if (await move("trustBadge", id, direction))
    await audit({ action: "cms.badge_reordered", actorId: actor.id, targetType: "TrustBadge", targetId: id, ip: actor.ip, meta: { direction } });
}

// ---- Contact messages ----

/** Salted hash of the visitor IP, or null when no salt is configured (then no IP is stored at all). */
export function hashIp(ip: string | null | undefined): string | null {
  const salt = process.env.IP_HASH_SALT;
  if (!ip || !salt) return null;
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export async function createContactMessage(input: ContactInput, ip: string | null) {
  const m = await db.contactMessage.create({ data: { ...input, ipHash: hashIp(ip) } });
  await audit({ action: "contact.message_received", targetType: "ContactMessage", targetId: m.id });
  return m;
}

export async function setMessageHandled(id: string, handled: boolean, actor: Actor) {
  const before = await db.contactMessage.findUnique({ where: { id }, select: { id: true } });
  if (!before) return;
  await db.contactMessage.update({
    where: { id },
    data: handled ? { handled, handledAt: new Date(), handledById: actor.id } : { handled, handledAt: null, handledById: null },
  });
  await audit({ action: "contact.message_handled", actorId: actor.id, targetType: "ContactMessage", targetId: id, ip: actor.ip, meta: { handled } });
}
