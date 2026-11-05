import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { invalidateOtherSessions } from "@/lib/auth/session";
import type { Prisma } from "@/generated/prisma/client";
import { generateTempPassword, type ProfileInput, type RoleName, type UserCreateInput, type UserEditInput } from "./schema";

// Admin user management and self-service rules. Admin callers must have checked the role already.

export class UserAdminError extends Error {}

type Actor = { id: string; ip?: string | null };
type Tx = Prisma.TransactionClient;
type LockedUser = { id: string; role: RoleName; status: "ACTIVE" | "INACTIVE"; deletedAt: Date | null };

/** Locks and returns the target row (FOR UPDATE), so concurrent changes to it are serialized. */
async function lockUser(tx: Tx, id: string): Promise<LockedUser> {
  const rows = await tx.$queryRaw<LockedUser[]>`SELECT id, role, status, deletedAt FROM User WHERE id = ${id} FOR UPDATE`;
  if (!rows[0]) throw new UserAdminError("کاربر پیدا نشد.");
  return rows[0];
}

const isActiveAdmin = (u: { role: string; status: string; deletedAt: Date | null }) => u.role === "SUPER_ADMIN" && u.status === "ACTIVE" && !u.deletedAt;

/**
 * Locks all active super admin rows (always first, in id order, so parallel changes queue instead of
 * deadlocking) and checks the acting admin is still one of them. Returns their ids.
 */
async function lockActiveAdmins(tx: Tx, actor: Actor) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM User WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE' AND deletedAt IS NULL ORDER BY id FOR UPDATE`;
  const ids = rows.map((r) => r.id);
  if (!ids.includes(actor.id)) throw new UserAdminError("دسترسی شما به‌عنوان مدیر کل دیگر معتبر نیست.");
  return ids;
}

/** Throws if removing `targetId` from the active super admins would leave none. */
function assertAnotherActiveAdmin(adminIds: string[], targetId: string) {
  if (!adminIds.some((id) => id !== targetId)) throw new UserAdminError("حداقل یک مدیر کل فعال باید در سیستم باقی بماند.");
}

function notSelf(id: string, actor: Actor, what: string) {
  if (id === actor.id) throw new UserAdminError(`نمی‌توانید ${what} حساب خودتان را تغییر دهید.`);
}

async function assertUnique(phone: string, email: string | null, exceptId?: string) {
  const not = exceptId ? { NOT: { id: exceptId } } : {};
  if (await db.user.findFirst({ where: { phone, ...not }, select: { id: true } })) throw new UserAdminError("این شماره موبایل برای کاربر دیگری ثبت شده است.");
  if (email && (await db.user.findFirst({ where: { email, ...not }, select: { id: true } }))) throw new UserAdminError("این ایمیل برای کاربر دیگری ثبت شده است.");
}

/** Creates an account with a temporary password (returned once) that must be changed at first login. */
export async function createUser(input: UserCreateInput, actor: Actor) {
  await assertUnique(input.phone, input.email);
  const tempPassword = generateTempPassword();
  const user = await db.user.create({ data: { ...input, passwordHash: await hashPassword(tempPassword), mustChangePassword: true } });
  await audit({ action: "user.created", actorId: actor.id, targetType: "User", targetId: user.id, ip: actor.ip, meta: { role: user.role } });
  return { user, tempPassword };
}

export async function updateUser(id: string, input: UserEditInput, actor: Actor) {
  const before = await db.user.findUnique({ where: { id } });
  if (!before) throw new UserAdminError("کاربر پیدا نشد.");
  if (before.deletedAt) throw new UserAdminError("کاربر حذف‌شده قابل ویرایش نیست.");
  await assertUnique(input.phone, input.email, id);
  await db.user.update({ where: { id }, data: input });
  const changed = (Object.keys(input) as (keyof UserEditInput)[]).filter((k) => before[k] !== input[k]);
  await audit({ action: "user.updated", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip, meta: { changed } });
}

export async function changeRole(id: string, role: RoleName, actor: Actor) {
  notSelf(id, actor, "نقش");
  const before = await db.$transaction(async (tx) => {
    const admins = await lockActiveAdmins(tx, actor);
    const u = await lockUser(tx, id);
    if (u.deletedAt) throw new UserAdminError("کاربر حذف‌شده قابل ویرایش نیست.");
    if (u.role === role) return u;
    if (isActiveAdmin(u)) assertAnotherActiveAdmin(admins, id);
    await tx.user.update({ where: { id }, data: { role, ...(role !== "STYLIST" ? { isSeniorStylist: false } : {}) } });
    // A role change ends current sessions so permissions apply immediately.
    await tx.session.deleteMany({ where: { userId: id } });
    return u;
  });
  if (before.role !== role) await audit({ action: "user.role_changed", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip, meta: { from: before.role, to: role } });
}

/** «آرایشگر ارشد» on/off. Only for STYLIST accounts; audited. Takes effect on the stylist's next request. */
export async function setSeniorStylist(id: string, on: boolean, actor: Actor) {
  const changed = await db.$transaction(async (tx) => {
    await lockActiveAdmins(tx, actor);
    const u = await lockUser(tx, id);
    if (u.deletedAt) throw new UserAdminError("کاربر حذف‌شده قابل ویرایش نیست.");
    if (u.role !== "STYLIST") throw new UserAdminError("فقط حساب آرایشگر می‌تواند آرایشگر ارشد باشد.");
    const cur = await tx.user.findUniqueOrThrow({ where: { id }, select: { isSeniorStylist: true } });
    if (cur.isSeniorStylist === on) return false;
    await tx.user.update({ where: { id }, data: { isSeniorStylist: on } });
    return true;
  });
  if (changed) await audit({ action: "user.senior_changed", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip, meta: { to: on } });
}

/** Deactivating ends all of the user's sessions. */
export async function setStatus(id: string, status: "ACTIVE" | "INACTIVE", actor: Actor) {
  notSelf(id, actor, "وضعیت");
  const before = await db.$transaction(async (tx) => {
    const admins = await lockActiveAdmins(tx, actor);
    const u = await lockUser(tx, id);
    if (u.deletedAt) throw new UserAdminError("کاربر حذف‌شده قابل ویرایش نیست.");
    if (u.status === status) return u;
    if (status === "INACTIVE" && isActiveAdmin(u)) assertAnotherActiveAdmin(admins, id);
    await tx.user.update({ where: { id }, data: { status } });
    if (status === "INACTIVE") {
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.loginChallenge.deleteMany({ where: { userId: id } });
    }
    return u;
  });
  if (before.status !== status) await audit({ action: "user.status_changed", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip, meta: { from: before.status, to: status } });
}

/** Soft delete only: the row stays (audit/financial history keeps pointing at it). */
export async function softDeleteUser(id: string, actor: Actor) {
  notSelf(id, actor, "وضعیت حذف");
  await db.$transaction(async (tx) => {
    const admins = await lockActiveAdmins(tx, actor);
    const u = await lockUser(tx, id);
    if (u.deletedAt) return;
    if (isActiveAdmin(u)) assertAnotherActiveAdmin(admins, id);
    await tx.user.update({ where: { id }, data: { deletedAt: new Date(), status: "INACTIVE" } });
    await tx.session.deleteMany({ where: { userId: id } });
    await tx.loginChallenge.deleteMany({ where: { userId: id } });
  });
  await audit({ action: "user.deleted", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip });
}

/** New temporary password (returned once); the user must change it and is logged out everywhere. */
export async function resetPassword(id: string, actor: Actor) {
  notSelf(id, actor, "رمز عبور از این بخش");
  const u = await db.user.findUnique({ where: { id }, select: { deletedAt: true } });
  if (!u) throw new UserAdminError("کاربر پیدا نشد.");
  if (u.deletedAt) throw new UserAdminError("کاربر حذف‌شده قابل ویرایش نیست.");
  const tempPassword = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id }, data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true } }),
    db.session.deleteMany({ where: { userId: id } }),
    db.loginChallenge.deleteMany({ where: { userId: id } }),
  ]);
  await audit({ action: "user.password_reset", actorId: actor.id, targetType: "User", targetId: id, ip: actor.ip });
  return tempPassword;
}

// ---- Self-service ----

export async function updateOwnProfile(input: ProfileInput, actor: Actor) {
  if (input.email && (await db.user.findFirst({ where: { email: input.email, NOT: { id: actor.id } }, select: { id: true } })))
    throw new UserAdminError("این ایمیل برای کاربر دیگری ثبت شده است.");
  const before = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true, email: true } });
  await db.user.update({ where: { id: actor.id }, data: input });
  const changed = (Object.keys(input) as (keyof ProfileInput)[]).filter((k) => before[k] !== input[k]);
  await audit({ action: "user.profile_updated", actorId: actor.id, targetType: "User", targetId: actor.id, ip: actor.ip, meta: { changed } });
}

/** Verifies the current password, stores the new one, clears mustChangePassword and logs out other sessions. */
export async function changeOwnPassword(current: string, next: string, actor: Actor & { sessionToken?: string }) {
  const u = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(u.passwordHash, current))) throw new UserAdminError("رمز عبور فعلی درست نیست.");
  if (current === next) throw new UserAdminError("رمز عبور جدید باید با رمز فعلی فرق داشته باشد.");
  await db.user.update({ where: { id: actor.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
  await invalidateOtherSessions(actor.id, actor.sessionToken);
  await audit({ action: "auth.password_changed", actorId: actor.id, targetType: "User", targetId: actor.id, ip: actor.ip });
}
