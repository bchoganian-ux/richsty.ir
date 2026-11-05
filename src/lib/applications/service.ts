import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { notify } from "@/lib/notifications/service";
import { hashIp } from "@/lib/cms/content-service";
import { MAX_SPECIALTIES, MAX_TEAM_MEMBERS } from "@/lib/cms/content-schema";
import { generateTempPassword } from "@/lib/users/schema";
import { deleteUploadIfUnused, saveImageUpload } from "@/lib/uploads/service";
import { Prisma } from "@/generated/prisma/client";
import { MAX_APPLICATION_PHOTO_BYTES, MAX_APPLICATION_PHOTOS, type ApplicationInput, type ApplicationStatusName } from "./schema";

// Cooperation requests («همکاری با ما»). Reviewers = active super admins and senior stylists.
// Approval creates the STYLIST account, its services and an UNPUBLISHED team profile in one transaction.

export class ApplicationError extends Error {}

type Actor = { id: string; ip?: string | null };
type Specialty = { id: string; name: string };

/** Reviewer check from the database (never trusts the caller's claims). */
export async function reviewerKind(userId: string): Promise<"ADMIN" | "SENIOR" | null> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { role: true, status: true, deletedAt: true, isSeniorStylist: true, mustChangePassword: true } });
  if (!u || u.status !== "ACTIVE" || u.deletedAt || u.mustChangePassword) return null;
  if (u.role === "SUPER_ADMIN") return "ADMIN";
  if (u.role === "STYLIST" && u.isSeniorStylist) return "SENIOR";
  return null;
}
async function assertReviewer(actor: Actor) {
  const kind = await reviewerKind(actor.id);
  if (!kind) throw new ApplicationError("اجازه بررسی درخواست‌های همکاری را ندارید.");
  return kind;
}

export function specialtiesOf(json: unknown): Specialty[] {
  return Array.isArray(json) ? json.filter((s): s is Specialty => !!s && typeof s === "object" && typeof (s as Specialty).id === "string" && typeof (s as Specialty).name === "string") : [];
}

/** Public submission. Photos are re-encoded and stored PRIVATE. Reviewers get an in-app notification. */
export async function createApplication(input: ApplicationInput, photos: File[], ip: string | null) {
  if (photos.length > MAX_APPLICATION_PHOTOS) throw new ApplicationError(`حداکثر ${MAX_APPLICATION_PHOTOS} عکس.`);
  if (photos.reduce((n, f) => n + f.size, 0) > MAX_APPLICATION_PHOTO_BYTES) throw new ApplicationError("حجم مجموع عکس‌ها باید حداکثر ۵ مگابایت باشد.");
  const services = await db.service.findMany({ where: { id: { in: input.serviceIds }, isActive: true }, select: { id: true, name: true } });
  if (services.length === 0) throw new ApplicationError("حداقل یک تخصص معتبر انتخاب کنید.");
  const uploads: { id: string }[] = [];
  for (const f of photos) uploads.push(await saveImageUpload(f, `نمونه‌کار ${input.name}`, { id: null, ip }, { visibility: "PRIVATE" }));
  const app = await db.$transaction(async (tx) => {
    const a = await tx.stylistApplication.create({
      data: {
        name: input.name,
        phone: input.phone,
        specialties: services.map((s) => ({ id: s.id, name: s.name })),
        yearsExperience: input.yearsExperience,
        description: input.description,
        ipHash: hashIp(ip),
        photos: { create: uploads.map((u) => ({ uploadId: u.id })) },
      },
    });
    const reviewers = await tx.user.findMany({
      where: { status: "ACTIVE", deletedAt: null, OR: [{ role: "SUPER_ADMIN" }, { role: "STYLIST", isSeniorStylist: true }] },
      select: { id: true, role: true },
    });
    await notify(
      tx,
      reviewers.map((r) => ({
        userId: r.id,
        type: "application.new" as const,
        title: "درخواست همکاری جدید",
        body: `${input.name}، ${input.yearsExperience} سال سابقه`,
        link: r.role === "SUPER_ADMIN" ? `/admin/applications/${a.id}` : `/stylist/senior/applications/${a.id}`,
      })),
    );
    return a;
  });
  await audit({ action: "application.created", actorId: null, targetType: "StylistApplication", targetId: app.id, ip, meta: { photos: uploads.length } });
  return app;
}

type Locked = { id: string; status: ApplicationStatusName };
async function lockApplication(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<Locked[]>`SELECT id, status FROM StylistApplication WHERE id = ${id} FOR UPDATE`;
  if (!rows[0]) throw new ApplicationError("درخواست پیدا نشد.");
  return rows[0];
}

/** «در حال بررسی» or «رد». Approved requests are final (the account exists). */
export async function setApplicationStatus(id: string, to: "REVIEWING" | "REJECTED", note: string | null, actor: Actor) {
  await assertReviewer(actor);
  const from = await db.$transaction(async (tx) => {
    const a = await lockApplication(tx, id);
    if (a.status === "APPROVED") throw new ApplicationError("این درخواست تأیید شده و حساب آرایشگر ساخته شده است؛ تغییر وضعیت ممکن نیست.");
    if (a.status === to && note === null) return a.status;
    await tx.stylistApplication.update({ where: { id }, data: { status: to, ...(note !== null ? { internalNote: note } : {}), decidedById: actor.id, decidedAt: new Date() } });
    return a.status;
  });
  await audit({ action: "application.status_changed", actorId: actor.id, targetType: "StylistApplication", targetId: id, ip: actor.ip, meta: { from, to } });
}

/**
 * Approves and creates the STYLIST account (temporary password, must be changed at first login), assigns the
 * chosen services that are still active and creates an unpublished team profile. Refuses if the phone already
 * has an account. Returns the temporary password ONCE (only its hash is stored).
 */
export async function approveApplication(id: string, note: string | null, actor: Actor) {
  const kind = await assertReviewer(actor);
  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  let result: { userId: string; name: string };
  try {
    result = await db.$transaction(async (tx) => {
      const locked = await lockApplication(tx, id);
      if (locked.status === "APPROVED") throw new ApplicationError("این درخواست قبلاً تأیید شده است.");
      const a = await tx.stylistApplication.findUniqueOrThrow({ where: { id } });
      if (await tx.user.findUnique({ where: { phone: a.phone }, select: { id: true } }))
        throw new ApplicationError("برای این شماره موبایل قبلاً حساب کاربری وجود دارد. درخواست تأیید نشد؛ مدیر می‌تواند از بخش «کاربران» نقش همان حساب را تنظیم کند.");
      if ((await tx.teamMember.count()) >= MAX_TEAM_MEMBERS) throw new ApplicationError(`حداکثر ${MAX_TEAM_MEMBERS} عضو تیم مجاز است.`);
      const user = await tx.user.create({ data: { name: a.name, phone: a.phone, role: "STYLIST", passwordHash, mustChangePassword: true } });
      const chosen = specialtiesOf(a.specialties);
      const active = await tx.service.findMany({ where: { id: { in: chosen.map((s) => s.id) }, isActive: true }, select: { id: true } });
      if (active.length) await tx.stylistService.createMany({ data: active.map((s) => ({ stylistId: user.id, serviceId: s.id })), skipDuplicates: true });
      const order = await tx.teamMember.aggregate({ _max: { sortOrder: true } });
      await tx.teamMember.create({
        data: {
          displayName: a.name,
          bio: a.description.slice(0, 2000),
          specialties: chosen.slice(0, MAX_SPECIALTIES).map((s) => s.name.slice(0, 40)),
          userId: user.id,
          isPublished: false,
          sortOrder: (order._max.sortOrder ?? -1) + 1,
        },
      });
      await tx.stylistApplication.update({ where: { id }, data: { status: "APPROVED", createdUserId: user.id, decidedById: actor.id, decidedAt: new Date(), ...(note !== null ? { internalNote: note } : {}) } });
      return { userId: user.id, name: a.name };
    });
  } catch (e) {
    // Parallel approval of two requests with the same phone: the unique index stops the second one.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ApplicationError("برای این شماره موبایل قبلاً حساب کاربری وجود دارد.");
    throw e;
  }
  await audit({ action: "application.approved", actorId: actor.id, targetType: "StylistApplication", targetId: id, ip: actor.ip, meta: { reviewer: kind, createdUserId: result.userId } });
  await audit({ action: "user.created", actorId: actor.id, targetType: "User", targetId: result.userId, ip: actor.ip, meta: { role: "STYLIST", source: "application", applicationId: id } });
  return { tempPassword, userId: result.userId };
}

/** Publishes the team profile of an approved request's account (admin or senior stylist). */
export async function publishApplicationProfile(id: string, actor: Actor) {
  await assertReviewer(actor);
  const a = await db.stylistApplication.findUnique({ where: { id }, select: { status: true, createdUserId: true } });
  if (!a || a.status !== "APPROVED" || !a.createdUserId) throw new ApplicationError("فقط پروفایل درخواست تأییدشده منتشر می‌شود.");
  const m = await db.teamMember.findUnique({ where: { userId: a.createdUserId }, select: { id: true, isPublished: true } });
  if (!m) throw new ApplicationError("پروفایل تیم پیدا نشد.");
  if (m.isPublished) return;
  await db.teamMember.update({ where: { id: m.id }, data: { isPublished: true } });
  await audit({ action: "application.profile_published", actorId: actor.id, targetType: "TeamMember", targetId: m.id, ip: actor.ip, meta: { applicationId: id } });
}

/** Upload id of an application photo, only for reviewers (others: null → 404). */
export async function applicationPhotoForViewer(photoId: string, viewerId: string) {
  if (!(await reviewerKind(viewerId))) return null;
  const p = await db.stylistApplicationPhoto.findUnique({ where: { id: photoId }, select: { uploadId: true } });
  return p?.uploadId ?? null;
}

/** Rejected requests older than `days`: delete their private photos (personal data minimisation; for a cron job). */
export async function purgeOldRejectedPhotos(days = 180, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const photos = await db.stylistApplicationPhoto.findMany({ where: { application: { status: "REJECTED", decidedAt: { lt: cutoff } } }, select: { id: true, uploadId: true } });
  for (const p of photos) {
    await db.stylistApplicationPhoto.delete({ where: { id: p.id } });
    await deleteUploadIfUnused(p.uploadId, { id: null });
  }
  return photos.length;
}
