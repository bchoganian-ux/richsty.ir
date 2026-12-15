import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { deleteUploadIfUnused, makePublicCopy, moveUploadFiles, saveImageUpload } from "@/lib/uploads/service";
import { hashIp } from "@/lib/cms/content-service";
import { Prisma } from "@/generated/prisma/client";

// Consent-aware portfolio. Publication needs (1) a publishable entry: AUTO entries need an active
// PUBLIC_PORTFOLIO consent for the booking, MANUAL entries a recorded admin declaration; and (2) admin
// approval (or the auto-publish setting, off by default). Private originals are never exposed:
// publishing makes re-encoded public copies; unpublishing/withdrawal deletes those copies.

export class PortfolioError extends Error {}
type Actor = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER"; ip?: string | null };
type Tx = Prisma.TransactionClient;
const TX = { maxWait: 15_000, timeout: 30_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

export const CONSENT_SCOPES = ["INTERNAL_ONLY", "CUSTOMER_VISIBLE", "PUBLIC_PORTFOLIO"] as const;
export type ConsentScopeName = (typeof CONSENT_SCOPES)[number];
export const CONSENT_SCOPE_LABELS: Record<ConsentScopeName, string> = {
  INTERNAL_ONLY: "فقط برای سوابق داخلی مجموعه",
  CUSTOMER_VISIBLE: "فقط برای خودم (در حساب کاربری‌ام)",
  PUBLIC_PORTFOLIO: "انتشار در نمونه‌کارهای عمومی سایت",
};

export const DEFAULT_CONSENT_TEXT =
  "با انتخاب «انتشار در نمونه‌کارهای عمومی»، اجازه می‌دهم عکس‌های قبل و بعد این نوبت پس از تأیید مدیر در بخش نمونه‌کارهای سایت نمایش داده شود. نام و اطلاعات تماس من هرگز نمایش داده نمی‌شود. هر زمان بخواهم می‌توانم این اجازه را از حساب کاربری‌ام لغو کنم و عکس‌ها فوراً از سایت حذف می‌شوند. (متن نمونه – باید توسط مدیر و مشاور حقوقی بازبینی شود.)";

// ---- Consent text (versioned) ----

export async function currentConsentText() {
  const t = await db.consentText.findFirst({ orderBy: { version: "desc" } });
  return t ?? { version: 0, body: DEFAULT_CONSENT_TEXT };
}

export async function saveConsentText(body: string, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  if (body.trim().length < 20) throw new PortfolioError("متن رضایت‌نامه کوتاه است.");
  const last = await db.consentText.findFirst({ orderBy: { version: "desc" }, select: { version: true } });
  const t = await db.consentText.create({ data: { version: (last?.version ?? 0) + 1, body: body.trim(), createdById: actor.id } });
  await audit({ action: "consent.text_updated", actorId: actor.id, targetType: "ConsentText", targetId: t.id, ip: actor.ip, meta: { version: t.version } });
  return t;
}

// ---- Settings ----

export async function getPortfolioSettings() {
  const s = await db.portfolioSetting.findUnique({ where: { id: "portfolio" } });
  return { autoPublish: s?.autoPublish ?? false, defaultDescription: s?.defaultDescription ?? null };
}
export async function savePortfolioSettings(input: { autoPublish: boolean; defaultDescription: string | null }, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  await db.portfolioSetting.upsert({ where: { id: "portfolio" }, create: { id: "portfolio", ...input }, update: input });
  await audit({ action: "portfolio.settings_updated", actorId: actor.id, targetType: "PortfolioSetting", targetId: "portfolio", ip: actor.ip, meta: input });
}

// ---- Consent ----

export async function activeConsent(bookingId: string, client: Tx | typeof db = db) {
  return client.portfolioConsent.findFirst({ where: { bookingId, withdrawnAt: null }, orderBy: { grantedAt: "desc" } });
}

/**
 * Unpublishes all entries of a booking inside `tx`. Nothing is deleted: the entry and its public copies are kept,
 * the copies' rows are switched to PRIVATE in the same transaction (so /media returns 404 at once), and their
 * files are moved out of the public folder after commit (`hideFiles`). Returns the copy ids to move.
 */
async function takeDown(tx: Tx, bookingId: string, status: "WITHDRAWN" | "UNPUBLISHED") {
  const entries = await tx.portfolioEntry.findMany({ where: { bookingId, status: { not: "WITHDRAWN" } } });
  const files: string[] = [];
  for (const e of entries) {
    if (e.publicBeforeId) files.push(e.publicBeforeId);
    if (e.publicAfterId) files.push(e.publicAfterId);
    const next = status === "WITHDRAWN" ? "WITHDRAWN" : e.status === "PUBLISHED" ? "UNPUBLISHED" : e.status;
    await tx.portfolioEntry.update({ where: { id: e.id }, data: { status: next, publishedAt: null } });
  }
  if (files.length) await tx.upload.updateMany({ where: { id: { in: files } }, data: { visibility: "PRIVATE" } });
  return { files, entries: entries.map((e) => e.id) };
}

/** Moves hidden copies' files out of the public folder (their rows are already PRIVATE). */
async function hideFiles(ids: string[]) {
  if (ids.length) await moveUploadFiles(ids, "PRIVATE");
}

async function removeFiles(ids: string[], actor: { id: string | null; ip?: string | null }) {
  for (const id of ids) await deleteUploadIfUnused(id, actor);
}

/** Customer sets the publication consent for their own booking (explicit opt-in; replaces the previous one). */
export async function setConsent(bookingId: string, input: { scope: ConsentScopeName; allowFaceVisible: boolean }, actor: Actor) {
  if (actor.role !== "CUSTOMER") throw new PortfolioError("فقط مشتری همان نوبت.");
  const b = await db.booking.findFirst({ where: { id: bookingId, customerId: actor.id }, select: { id: true } });
  if (!b) throw new PortfolioError("رزرو پیدا نشد.");
  const text = await currentConsentText();
  const r = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM Booking WHERE id = ${bookingId} FOR UPDATE`;
    const now = new Date();
    await tx.portfolioConsent.updateMany({ where: { bookingId, withdrawnAt: null }, data: { withdrawnAt: now } });
    const c = await tx.portfolioConsent.create({ data: { customerId: actor.id, bookingId, scope: input.scope, allowFaceVisible: input.allowFaceVisible, textVersion: text.version, ipHash: hashIp(actor.ip) } });
    // A new consent after a withdrawal brings the kept entry back (unpublished); publishing still needs PUBLIC + admin.
    await tx.portfolioEntry.updateMany({ where: { bookingId, status: "WITHDRAWN" }, data: { status: "UNPUBLISHED" } });
    // Anything below PUBLIC_PORTFOLIO takes published entries down at once.
    const down = input.scope === "PUBLIC_PORTFOLIO" ? { files: [], entries: [] } : await takeDown(tx, bookingId, "UNPUBLISHED");
    await tx.portfolioEntry.updateMany({ where: { bookingId, status: { not: "WITHDRAWN" } }, data: { consentId: c.id } });
    return { c, down };
  }, TX);
  await hideFiles(r.down.files);
  await audit({ action: "consent.granted", actorId: actor.id, targetType: "Booking", targetId: bookingId, ip: actor.ip, meta: { scope: input.scope, allowFaceVisible: input.allowFaceVisible, textVersion: text.version } });
  if (input.scope === "PUBLIC_PORTFOLIO") await maybeAutoPublish(bookingId);
  return r.c;
}

/** Customer withdraws consent: entries are taken down in the same transaction and marked WITHDRAWN; nothing is deleted. */
export async function withdrawConsent(bookingId: string, actor: Actor) {
  if (actor.role !== "CUSTOMER") throw new PortfolioError("فقط مشتری همان نوبت.");
  const b = await db.booking.findFirst({ where: { id: bookingId, customerId: actor.id }, select: { id: true } });
  if (!b) throw new PortfolioError("رزرو پیدا نشد.");
  const r = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM Booking WHERE id = ${bookingId} FOR UPDATE`;
    const n = await tx.portfolioConsent.updateMany({ where: { bookingId, withdrawnAt: null }, data: { withdrawnAt: new Date() } });
    const down = await takeDown(tx, bookingId, "WITHDRAWN");
    return { n: n.count, down };
  }, TX);
  await hideFiles(r.down.files);
  if (r.n) await audit({ action: "consent.withdrawn", actorId: actor.id, targetType: "Booking", targetId: bookingId, ip: actor.ip, meta: { entries: r.down.entries.length } });
  return r.n > 0;
}

// ---- Entries ----

/** Creates the DRAFT entry for a completed booking with ≥1 BEFORE and ≥1 AFTER photo. Idempotent per booking. */
export async function createDraftFromBooking(bookingId: string) {
  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      photos: { orderBy: { createdAt: "asc" }, select: { kind: true, uploadId: true } },
      service: { select: { categoryId: true } },
      package: { select: { services: { select: { service: { select: { categoryId: true } } } } } },
      history: { where: { toStatus: "COMPLETED" }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  });
  if (!b || b.status !== "COMPLETED") return null;
  const before = b.photos.find((p) => p.kind === "BEFORE");
  const after = b.photos.find((p) => p.kind === "AFTER");
  if (!before || !after) return null;
  const existing = await db.portfolioEntry.findUnique({ where: { bookingId } });
  if (existing) return existing;
  const settings = await getPortfolioSettings();
  const consent = await activeConsent(bookingId);
  try {
    const e = await db.portfolioEntry.create({
      data: {
        source: "AUTO",
        bookingId,
        consentId: consent?.id ?? null,
        serviceName: b.itemName,
        categoryId: b.service?.categoryId ?? b.package?.services.find((s) => s.service.categoryId)?.service.categoryId ?? null,
        stylistId: b.stylistId,
        completedAt: b.history[0]?.createdAt ?? new Date(),
        description: settings.defaultDescription,
        beforeUploadId: before.uploadId,
        afterUploadId: after.uploadId,
      },
    });
    await audit({ action: "portfolio.created", targetType: "PortfolioEntry", targetId: e.id, meta: { bookingId, source: "AUTO" } });
    await maybeAutoPublish(bookingId);
    return e;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return db.portfolioEntry.findUnique({ where: { bookingId } });
    throw err;
  }
}

export async function createDraftSafely(bookingId: string) {
  try {
    await createDraftFromBooking(bookingId);
  } catch (error) {
    logger.error("portfolio draft failed", { error, bookingId });
  }
}

/** Auto-publish (setting, default off) when an active PUBLIC_PORTFOLIO consent exists. */
async function maybeAutoPublish(bookingId: string) {
  if (!(await getPortfolioSettings()).autoPublish) return;
  const e = await db.portfolioEntry.findUnique({ where: { bookingId } });
  if (e && (e.status === "DRAFT" || e.status === "UNPUBLISHED")) {
    try {
      await publishEntry(e.id, null);
    } catch (error) {
      logger.warn("auto-publish skipped", { error: error instanceof Error ? error.message : error });
    }
  }
}

/** Why an entry cannot be published (null = publishable). Checked again inside the publish transaction. */
export async function publishBlocker(e: { source: string; status: string; bookingId: string | null; manualDeclaration: string | null }, client: Tx | typeof db = db): Promise<string | null> {
  if (e.status === "WITHDRAWN") return "رضایت مشتری لغو شده است؛ این نمونه‌کار دیگر منتشر نمی‌شود.";
  if (e.source === "MANUAL") return e.manualDeclaration?.trim() ? null : "اعلام وجود رضایت مشتری ثبت نشده است.";
  if (!e.bookingId) return "رزرو مرتبط پیدا نشد.";
  const c = await activeConsent(e.bookingId, client);
  if (!c) return "مشتری اجازه انتشار نداده است.";
  if (c.scope !== "PUBLIC_PORTFOLIO") return "اجازه مشتری فقط برای استفاده غیرعمومی است.";
  return null;
}

/**
 * Admin approval (actor) or auto-publish (null). Re-uses the kept (hidden) public copies when the entry has them,
 * otherwise makes new ones; then re-checks consent under a lock and switches the copies to PUBLIC.
 */
export async function publishEntry(id: string, actor: Actor | null) {
  if (actor && actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  const e = await db.portfolioEntry.findUnique({ where: { id } });
  if (!e) throw new PortfolioError("نمونه‌کار پیدا نشد.");
  if (e.status === "PUBLISHED") return false;
  const blocked = await publishBlocker(e);
  if (blocked) throw new PortfolioError(blocked);
  const sys = { id: actor?.id ?? null, ip: actor?.ip ?? null }; // auto-publish has no human actor
  const reuse = !!(e.publicBeforeId && e.publicAfterId);
  const pubBefore = reuse ? e.publicBeforeId! : (await makePublicCopy(e.beforeUploadId, `${e.serviceName} – قبل`, sys)).id;
  const pubAfter = reuse ? e.publicAfterId! : (await makePublicCopy(e.afterUploadId, `${e.serviceName} – بعد`, sys)).id;
  const copies = [pubBefore, pubAfter];
  // Files go back to the public folder first; they are served only once the rows are PUBLIC (in the transaction).
  if (reuse) await moveUploadFiles(copies, "PUBLIC");
  const ok = await db.$transaction(async (tx) => {
    if (e.bookingId) await tx.$queryRaw`SELECT id FROM Booking WHERE id = ${e.bookingId} FOR UPDATE`; // serialise with consent changes
    const cur = await tx.portfolioEntry.findUniqueOrThrow({ where: { id } });
    if (cur.status === "PUBLISHED" || (await publishBlocker(cur, tx))) return false;
    await tx.upload.updateMany({ where: { id: { in: copies } }, data: { visibility: "PUBLIC" } });
    await tx.portfolioEntry.update({ where: { id }, data: { status: "PUBLISHED", publicBeforeId: pubBefore, publicAfterId: pubAfter, publishedAt: new Date(), publishedById: actor?.id ?? null } });
    return true;
  }, TX);
  if (!ok) {
    if (reuse) await hideFiles(copies);
    else await removeFiles(copies, sys);
    const again = await db.portfolioEntry.findUniqueOrThrow({ where: { id } });
    if (again.status === "PUBLISHED") return false;
    throw new PortfolioError((await publishBlocker(again)) ?? "انتشار انجام نشد.");
  }
  await audit({ action: "portfolio.published", actorId: actor?.id ?? null, targetType: "PortfolioEntry", targetId: id, ip: sys.ip, meta: { auto: !actor } });
  return true;
}

export async function unpublishEntry(id: string, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  const files = await db.$transaction(async (tx) => {
    const e = await tx.portfolioEntry.findUnique({ where: { id } });
    if (!e || e.status !== "PUBLISHED") return null;
    await tx.portfolioEntry.update({ where: { id }, data: { status: "UNPUBLISHED", publishedAt: null } });
    const ids = [e.publicBeforeId, e.publicAfterId].filter((x): x is string => !!x);
    if (ids.length) await tx.upload.updateMany({ where: { id: { in: ids } }, data: { visibility: "PRIVATE" } });
    return ids;
  }, TX);
  if (!files) return false;
  await hideFiles(files);
  await audit({ action: "portfolio.unpublished", actorId: actor.id, targetType: "PortfolioEntry", targetId: id, ip: actor.ip });
  return true;
}

export async function updateEntry(id: string, input: { description: string | null; categoryId: string | null; sortOrder: number; serviceName: string }, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  if (input.categoryId && !(await db.serviceCategory.findUnique({ where: { id: input.categoryId }, select: { id: true } }))) throw new PortfolioError("دسته نامعتبر است.");
  await db.portfolioEntry.update({ where: { id }, data: input });
  await audit({ action: "portfolio.updated", actorId: actor.id, targetType: "PortfolioEntry", targetId: id, ip: actor.ip });
}

/** Deletes an entry and its public copies. Booking photos (originals of AUTO entries) stay with the booking. */
export async function deleteEntry(id: string, actor: Actor) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  const e = await db.portfolioEntry.findUnique({ where: { id } });
  if (!e) return;
  await db.portfolioEntry.delete({ where: { id } });
  const files = [e.publicBeforeId, e.publicAfterId, ...(e.source === "MANUAL" ? [e.beforeUploadId, e.afterUploadId] : [])].filter((x): x is string => !!x);
  await removeFiles(files, actor);
  await audit({ action: "portfolio.deleted", actorId: actor.id, targetType: "PortfolioEntry", targetId: id, ip: actor.ip, meta: { source: e.source } });
}

/** Admin-uploaded entry; the admin must declare that the customer's consent exists (recorded). */
export async function createManualEntry(
  input: { serviceName: string; categoryId: string | null; stylistId: string | null; description: string | null; declaration: string; before: File; after: File },
  actor: Actor,
) {
  if (actor.role !== "SUPER_ADMIN") throw new PortfolioError("فقط مدیر.");
  if (input.declaration.trim().length < 10) throw new PortfolioError("توضیح رضایت مشتری را کامل بنویسید.");
  if (input.stylistId && !(await db.user.findFirst({ where: { id: input.stylistId, role: "STYLIST" }, select: { id: true } }))) throw new PortfolioError("آرایشگر نامعتبر است.");
  const before = await saveImageUpload(input.before, `${input.serviceName} – قبل`, actor, { visibility: "PRIVATE" });
  const after = await saveImageUpload(input.after, `${input.serviceName} – بعد`, actor, { visibility: "PRIVATE" });
  const e = await db.portfolioEntry.create({
    data: {
      source: "MANUAL",
      serviceName: input.serviceName,
      categoryId: input.categoryId,
      stylistId: input.stylistId,
      description: input.description,
      completedAt: new Date(),
      manualDeclaration: input.declaration.trim().slice(0, 500),
      beforeUploadId: before.id,
      afterUploadId: after.id,
    },
  });
  await audit({ action: "portfolio.created", actorId: actor.id, targetType: "PortfolioEntry", targetId: e.id, ip: actor.ip, meta: { source: "MANUAL", declaration: e.manualDeclaration } });
  return e;
}
