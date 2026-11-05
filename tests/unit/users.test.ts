import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Secret, TOTP } from "otpauth";

process.env.TOTP_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");

let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sessionToken ? { value: sessionToken } : undefined), set() {}, delete() {} }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.20" }),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, hashToken, validateSessionToken } from "@/lib/auth/session";
import { assertRole, ForbiddenError } from "@/lib/auth/guard";
import { decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import { generateRecoveryCodes, hashRecoveryCode, verifyTotp } from "@/lib/auth/totp";
import { confirmEnrollment, disableTwoFactor, startEnrollment, verifySecondFactor, TwoFactorError } from "@/lib/auth/two-factor";
import { changeOwnPassword, changeRole, createUser, resetPassword, setSeniorStylist, setStatus, softDeleteUser, UserAdminError } from "@/lib/users/service";
import { getUserMetrics, listAuditLogs, listUsers } from "@/lib/users/queries";
import { auditQuerySchema, generateTempPassword, userListQuerySchema } from "@/lib/users/schema";
import * as actions from "@/lib/users/actions";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  sessionToken = undefined;
  await resetDb();
});

let phoneSeq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", extra: Record<string, unknown> = {}) {
  const phone = `0912${String(1000000 + phoneSeq++).padStart(7, "0")}`;
  return db.user.create({ data: { name: `${role} ${phoneSeq}`, phone, passwordHash: await hashPassword("old-password-123"), role, ...extra } });
}
async function loginAs(user: { id: string }) {
  sessionToken = (await createSession(user.id)).token;
  return sessionToken;
}
const actorOf = (u: { id: string }) => ({ id: u.id, ip: null });
function fd(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}
const activeAdmins = () => db.user.count({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null } });
const totpFor = (secret: string) => new TOTP({ algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) });
async function pendingSecret(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  return decryptSecret(u.totpSecretEnc!)!;
}

describe("self-protection and the last super admin", () => {
  it("an admin cannot change their own role, status, deletion or reset their own password here", async () => {
    const a = await mkUser("SUPER_ADMIN");
    await mkUser("SUPER_ADMIN");
    await expect(changeRole(a.id, "CUSTOMER", actorOf(a))).rejects.toThrow(UserAdminError);
    await expect(setStatus(a.id, "INACTIVE", actorOf(a))).rejects.toThrow(UserAdminError);
    await expect(softDeleteUser(a.id, actorOf(a))).rejects.toThrow(UserAdminError);
    await expect(resetPassword(a.id, actorOf(a))).rejects.toThrow(UserAdminError);
    expect(await db.user.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null });
  });

  it("an admin can demote another admin; a non-admin actor is refused inside the transaction", async () => {
    const a = await mkUser("SUPER_ADMIN");
    const b = await mkUser("SUPER_ADMIN");
    await changeRole(b.id, "STYLIST", actorOf(a));
    expect(await activeAdmins()).toBe(1);
    // b is no longer an admin: even if b's request had passed the page check, the service refuses it.
    await expect(changeRole(a.id, "CUSTOMER", actorOf(b))).rejects.toThrow(UserAdminError);
    expect(await activeAdmins()).toBe(1);
  });

  for (const op of ["demote", "deactivate", "delete"] as const) {
    it(`two admins who ${op} each other at the same time: exactly one succeeds, one admin remains`, async () => {
      const a = await mkUser("SUPER_ADMIN");
      const b = await mkUser("SUPER_ADMIN");
      const run = (target: string, actor: { id: string }) =>
        op === "demote" ? changeRole(target, "CUSTOMER", actorOf(actor)) : op === "deactivate" ? setStatus(target, "INACTIVE", actorOf(actor)) : softDeleteUser(target, actorOf(actor));
      const results = await Promise.allSettled([run(b.id, a), run(a.id, b)]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      expect(rejected.reason).toBeInstanceOf(UserAdminError);
      expect(await activeAdmins()).toBe(1);
    });
  }

  it("deactivating and deleting revoke all sessions; deleted users cannot log in or be edited", async () => {
    const a = await mkUser("SUPER_ADMIN");
    const c = await mkUser("CUSTOMER");
    const t1 = (await createSession(c.id)).token;
    await createSession(c.id);
    await setStatus(c.id, "INACTIVE", actorOf(a));
    expect(await db.session.count({ where: { userId: c.id } })).toBe(0);
    expect(await validateSessionToken(t1)).toBeNull();
    await setStatus(c.id, "ACTIVE", actorOf(a));
    const t2 = (await createSession(c.id)).token;
    await softDeleteUser(c.id, actorOf(a));
    expect(await validateSessionToken(t2)).toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ status: "INACTIVE", deletedAt: expect.any(Date) });
    await expect(changeRole(c.id, "STYLIST", actorOf(a))).rejects.toThrow(UserAdminError);
    expect(await db.auditLog.count({ where: { targetId: c.id, action: { in: ["user.status_changed", "user.deleted"] } } })).toBe(3);
  });

  it("role change ends the user's sessions so new permissions apply at once", async () => {
    const a = await mkUser("SUPER_ADMIN");
    const s = await mkUser("STYLIST");
    const t = (await createSession(s.id)).token;
    await changeRole(s.id, "CUSTOMER", actorOf(a));
    expect(await validateSessionToken(t)).toBeNull();
  });
});

describe("passwords", () => {
  it("admin-created users get a one-time temp password and must change it", async () => {
    const a = await mkUser("SUPER_ADMIN");
    const { user, tempPassword } = await createUser({ name: "آرایشگر جدید", phone: "09121112233", email: null, role: "STYLIST" }, actorOf(a));
    expect(tempPassword).toMatch(/^[A-Za-z2-9]{14}$/);
    expect(user.mustChangePassword).toBe(true);
    expect(await verifyPassword(user.passwordHash, tempPassword)).toBe(true);
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain(tempPassword);
    await expect(createUser({ name: "تکراری", phone: "09121112233", email: null, role: "CUSTOMER" }, actorOf(a))).rejects.toThrow(UserAdminError);
    expect(new Set(Array.from({ length: 20 }, generateTempPassword)).size).toBe(20);
  });

  it("admin reset sets a temp password, requires a change and logs the user out", async () => {
    const a = await mkUser("SUPER_ADMIN");
    const c = await mkUser("CUSTOMER");
    const t = (await createSession(c.id)).token;
    const temp = await resetPassword(c.id, actorOf(a));
    const after = await db.user.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.mustChangePassword).toBe(true);
    expect(await verifyPassword(after.passwordHash, temp)).toBe(true);
    expect(await verifyPassword(after.passwordHash, "old-password-123")).toBe(false);
    expect(await validateSessionToken(t)).toBeNull();
  });

  it("changing your own password checks the current one, keeps this session and ends the others", async () => {
    const c = await mkUser("CUSTOMER", { mustChangePassword: true });
    const here = (await createSession(c.id)).token;
    const elsewhere = (await createSession(c.id)).token;
    await expect(changeOwnPassword("wrong-password", "new-password-456", { id: c.id, sessionToken: here })).rejects.toThrow(UserAdminError);
    await changeOwnPassword("old-password-123", "new-password-456", { id: c.id, sessionToken: here });
    expect(await validateSessionToken(here)).not.toBeNull();
    expect(await validateSessionToken(elsewhere)).toBeNull();
    const u = await db.user.findUniqueOrThrow({ where: { id: c.id } });
    expect(u.mustChangePassword).toBe(false);
    expect(await verifyPassword(u.passwordHash, "new-password-456")).toBe(true);
  });

  it("while a password change is pending, role-protected actions are refused but changing the password works", async () => {
    const a = await mkUser("SUPER_ADMIN", { mustChangePassword: true });
    await loginAs(a);
    await expect(assertRole(["SUPER_ADMIN"])).rejects.toThrow(ForbiddenError);
    await expect(actions.createUserAction(undefined, fd({ name: "x y", phone: "09121110000", email: "", role: "CUSTOMER" }))).rejects.toThrow(ForbiddenError);
    const mismatch = await actions.changePasswordAction(undefined, fd({ current: "old-password-123", next: "brand-new-pass-1", confirm: "different-pass-1" }));
    expect(mismatch?.fieldErrors?.confirm).toBeTruthy();
    await expect(actions.changePasswordAction(undefined, fd({ current: "old-password-123", next: "brand-new-pass-1", confirm: "brand-new-pass-1" }))).rejects.toThrow("REDIRECT:/admin");
    await expect(assertRole(["SUPER_ADMIN"])).resolves.toMatchObject({ id: a.id });
  });

  it("password change is rate limited (5 tries per 15 minutes)", async () => {
    const c = await mkUser("CUSTOMER");
    await loginAs(c);
    for (let i = 0; i < 5; i++) expect((await actions.changePasswordAction(undefined, fd({ current: "bad-guess-000", next: "brand-new-pass-1", confirm: "brand-new-pass-1" })))?.error).toBe("رمز عبور فعلی درست نیست.");
    expect((await actions.changePasswordAction(undefined, fd({ current: "old-password-123", next: "brand-new-pass-1", confirm: "brand-new-pass-1" })))?.error).toMatch(/زیاد/);
  });
});

describe("secret encryption (AES-256-GCM)", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP");
    const b = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(a).not.toBe(b);
    expect(a).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(a)).toBe("JBSWY3DPEHPK3PXP");
  });
  it("detects tampering and a wrong key", () => {
    const v = encryptSecret("secret-value");
    const [ver, iv, tag, data] = v.split(".");
    const flip = (s: string) => (s[0] === "A" ? "B" : "A") + s.slice(1);
    expect(decryptSecret([ver, iv, tag, flip(data)].join("."))).toBeNull();
    expect(decryptSecret([ver, iv, flip(tag), data].join("."))).toBeNull();
    expect(decryptSecret([ver, flip(iv), tag, data].join("."))).toBeNull();
    expect(decryptSecret("garbage")).toBeNull();
    const saved = process.env.TOTP_ENCRYPTION_KEY;
    process.env.TOTP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(decryptSecret(v)).toBeNull();
    process.env.TOTP_ENCRYPTION_KEY = "";
    expect(() => encryptSecret("x")).toThrow(/TOTP_ENCRYPTION_KEY/);
    process.env.TOTP_ENCRYPTION_KEY = saved;
  });
});

describe("TOTP and recovery codes", () => {
  const secret = new Secret({ size: 20 }).base32;
  const t = totpFor(secret);

  it("accepts the current code (and ±30 s drift), rejects others and replays", () => {
    const now = Date.now();
    const step = verifyTotp(secret, t.generate({ timestamp: now }), null, now);
    expect(step).toBe(Math.floor(now / 30000));
    expect(verifyTotp(secret, t.generate({ timestamp: now - 30000 }), null, now)).not.toBeNull();
    expect(verifyTotp(secret, t.generate({ timestamp: now - 120000 }), null, now)).toBeNull();
    expect(verifyTotp(secret, "12345", null, now)).toBeNull();
    expect(verifyTotp(secret, t.generate({ timestamp: now }), step, now)).toBeNull(); // replay
    const persian = t.generate({ timestamp: now }).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    expect(verifyTotp(secret, persian, null, now)).toBe(step);
  });

  it("enrollment: confirm with a code, 10 hashed recovery codes; a code works only once; recovery codes are single-use", async () => {
    const a = await mkUser("SUPER_ADMIN");
    await startEnrollment(actorOf(a));
    const s = await pendingSecret(a.id);
    await expect(confirmEnrollment("000000", actorOf(a))).rejects.toThrow(TwoFactorError);
    const codes = await confirmEnrollment(totpFor(s).generate(), actorOf(a));
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    const stored = await db.recoveryCode.findMany({ where: { userId: a.id } });
    expect(stored.map((r) => r.codeHash).sort()).toEqual(codes.map(hashRecoveryCode).sort());
    expect(JSON.stringify(stored)).not.toContain(codes[0]);

    // The code used for enrollment cannot be reused to log in (same time step).
    expect(await verifySecondFactor(a.id, totpFor(s).generate())).toBeNull();
    expect(await verifySecondFactor(a.id, codes[0].toUpperCase())).toBe("recovery");
    expect(await verifySecondFactor(a.id, codes[0])).toBeNull();
    // Two parallel uses of the same recovery code: only one wins.
    const both = await Promise.all([verifySecondFactor(a.id, codes[1]), verifySecondFactor(a.id, codes[1])]);
    expect(both.filter((r) => r === "recovery")).toHaveLength(1);
    expect(await db.recoveryCode.count({ where: { userId: a.id, usedAt: null } })).toBe(8);
    expect(await verifySecondFactor(a.id, generateRecoveryCodes(1)[0])).toBeNull();
  });

  it("disable requires the password and a valid code", async () => {
    const a = await mkUser("SUPER_ADMIN");
    await startEnrollment(actorOf(a));
    const codes = await confirmEnrollment(totpFor(await pendingSecret(a.id)).generate(), actorOf(a));
    await expect(disableTwoFactor("wrong", codes[0], actorOf(a))).rejects.toThrow(TwoFactorError);
    await expect(disableTwoFactor("old-password-123", "111111", actorOf(a))).rejects.toThrow(TwoFactorError);
    await disableTwoFactor("old-password-123", codes[2], actorOf(a));
    expect(await db.user.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ totpSecretEnc: null, totpEnabledAt: null });
    expect(await db.recoveryCode.count({ where: { userId: a.id } })).toBe(0);
  });
});

describe("admin user actions authorization (incl. IDOR)", () => {
  const calls = (targetId: string): Record<string, () => Promise<unknown>> => ({
    createUserAction: () => actions.createUserAction(undefined, fd({ name: "هکر", phone: "09121119999", email: "", role: "SUPER_ADMIN" })),
    updateUserAction: () => actions.updateUserAction(undefined, fd({ id: targetId, name: "تغییر", phone: "09121119998", email: "" })),
    changeRoleAction: () => actions.changeRoleAction(undefined, fd({ id: targetId, role: "SUPER_ADMIN" })),
    setStatusAction: () => actions.setStatusAction(undefined, fd({ id: targetId, status: "INACTIVE" })),
    deleteUserAction: () => actions.deleteUserAction(undefined, fd({ id: targetId })),
    resetPasswordAction: () => actions.resetPasswordAction(undefined, fd({ id: targetId })),
    startTwoFactorAction: () => actions.startTwoFactorAction(),
    confirmTwoFactorAction: () => actions.confirmTwoFactorAction(undefined, fd({ code: "123456" })),
    disableTwoFactorAction: () => actions.disableTwoFactorAction(undefined, fd({ password: "x", code: "123456" })),
  });

  it("guests, customers and stylists cannot run any admin user action on another user", async () => {
    const victim = await mkUser("CUSTOMER");
    const before = await db.user.findUniqueOrThrow({ where: { id: victim.id } });
    for (const call of Object.values(calls(victim.id))) await expect(call()).rejects.toThrow(ForbiddenError);
    for (const role of ["CUSTOMER", "STYLIST"] as const) {
      await loginAs(await mkUser(role));
      for (const call of Object.values(calls(victim.id))) await expect(call()).rejects.toThrow(ForbiddenError);
    }
    expect(await db.user.findUniqueOrThrow({ where: { id: victim.id } })).toEqual(before);
    expect(await db.user.count({ where: { phone: "09121119999" } })).toBe(0);
  });

  it("profile update only touches the signed-in user (an id in the form is ignored)", async () => {
    const victim = await mkUser("CUSTOMER");
    const me = await mkUser("CUSTOMER");
    await loginAs(me);
    expect(await actions.updateProfileAction(undefined, fd({ id: victim.id, name: "نام تازه", email: "me@example.test", phone: "09129999999" }))).toMatchObject({ success: expect.any(String) });
    expect(await db.user.findUniqueOrThrow({ where: { id: me.id } })).toMatchObject({ name: "نام تازه", email: "me@example.test", phone: me.phone });
    expect((await db.user.findUniqueOrThrow({ where: { id: victim.id } })).name).toBe(victim.name);
  });

  it("admin creates a user (temp password returned once) and gets clear errors for self-changes", async () => {
    const a = await mkUser("SUPER_ADMIN");
    await loginAs(a);
    const r = await actions.createUserAction(undefined, fd({ name: "مشتری تازه", phone: "۰۹۱۲۱۲۳۰۰۰۰", email: "", role: "CUSTOMER" }));
    expect(r?.secret).toMatch(/^[A-Za-z2-9]{14}$/);
    expect(await db.user.count({ where: { phone: "09121230000", mustChangePassword: true } })).toBe(1);
    expect((await actions.changeRoleAction(undefined, fd({ id: a.id, role: "CUSTOMER" })))?.error).toMatch(/خودتان/);
    expect((await actions.setStatusAction(undefined, fd({ id: a.id, status: "INACTIVE" })))?.error).toMatch(/خودتان/);
  });
});

describe("lists, metrics and audit viewer", () => {
  it("search, filters and pagination; bad query values fall back to defaults", async () => {
    await mkUser("SUPER_ADMIN");
    for (let i = 0; i < 22; i++) await mkUser("CUSTOMER");
    const s = await mkUser("STYLIST", { name: "زهرا آرایشگر" });
    const del = await mkUser("CUSTOMER", { deletedAt: new Date() });
    expect((await listUsers(userListQuerySchema.parse({}))).total).toBe(24);
    expect((await listUsers(userListQuerySchema.parse({ page: "2" }))).rows).toHaveLength(4);
    expect((await listUsers(userListQuerySchema.parse({ role: "STYLIST" }))).rows.map((r) => r.id)).toEqual([s.id]);
    expect((await listUsers(userListQuerySchema.parse({ q: "زهرا" }))).total).toBe(1);
    expect((await listUsers(userListQuerySchema.parse({ q: s.phone.slice(-5).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) }))).rows[0].id).toBe(s.id);
    expect((await listUsers(userListQuerySchema.parse({ deleted: "only" }))).rows.map((r) => r.id)).toEqual([del.id]);
    expect(userListQuerySchema.parse({ role: "HACKER", page: "-3", deleted: "x" })).toMatchObject({ role: undefined, page: 1, deleted: "exclude" });
  });

  it("metrics follow the written definitions", async () => {
    const day = 24 * 60 * 60 * 1000;
    const now = new Date();
    await mkUser("SUPER_ADMIN", { lastLoginAt: now });
    await mkUser("STYLIST", { lastLoginAt: new Date(now.getTime() - 40 * day), createdAt: new Date(now.getTime() - 60 * day) });
    await mkUser("CUSTOMER", { status: "INACTIVE", createdAt: new Date(now.getTime() - 10 * day) });
    await mkUser("CUSTOMER", { lastLoginAt: new Date(now.getTime() - 2 * day) });
    await mkUser("CUSTOMER", { deletedAt: now, lastLoginAt: now });
    expect(await getUserMetrics(now)).toEqual({ total: 4, deleted: 1, superAdmins: 1, stylists: 1, customers: 2, active: 3, loggedIn30d: 2, new7d: 2, new30d: 3 });
  });

  it("audit viewer filters by action, actor and Tehran date", async () => {
    const a = await mkUser("SUPER_ADMIN", { name: "مدیر ممیزی" });
    await db.auditLog.createMany({
      data: [
        { action: "user.created", actorId: a.id, createdAt: new Date("2026-10-01T21:00:00Z") }, // 2 Oct 00:30 Tehran
        { action: "user.deleted", actorId: a.id, createdAt: new Date("2026-10-05T10:00:00Z") },
        { action: "auth.login", createdAt: new Date("2026-10-05T10:00:00Z") },
      ],
    });
    expect((await listAuditLogs(auditQuerySchema.parse({ action: "user." }))).total).toBe(2);
    expect((await listAuditLogs(auditQuerySchema.parse({ actor: "ممیزی" }))).total).toBe(2);
    expect((await listAuditLogs(auditQuerySchema.parse({ actor: a.phone }))).total).toBe(2);
    expect((await listAuditLogs(auditQuerySchema.parse({ from: "2026-10-02", to: "2026-10-02" }))).rows.map((r) => r.action)).toEqual(["user.created"]);
    expect(auditQuerySchema.parse({ action: "x'; DROP", from: "yesterday" })).toMatchObject({ action: "", from: undefined });
  });
});

describe("login session fields", () => {
  it("session user carries mustChangePassword and 2FA state, never the password hash or secret", async () => {
    const u = await mkUser("SUPER_ADMIN", { mustChangePassword: true, totpEnabledAt: new Date(), totpSecretEnc: "v1.x.y.z" });
    const v = await validateSessionToken((await createSession(u.id)).token);
    expect(v?.user).toMatchObject({ mustChangePassword: true, twoFactorEnabled: true });
    expect(JSON.stringify(v)).not.toMatch(/passwordHash|totpSecretEnc|v1\.x/);
    expect(hashToken("a")).toHaveLength(64);
  });
});

describe("senior stylist (آرایشگر ارشد)", () => {
  it("admin turns it on for a stylist only; audited; the session carries it; a role change clears it", async () => {
    const admin = await mkUser("SUPER_ADMIN");
    const stylist = await mkUser("STYLIST");
    const customer = await mkUser("CUSTOMER");
    await expect(setSeniorStylist(customer.id, true, actorOf(admin))).rejects.toThrow(UserAdminError);
    await setSeniorStylist(stylist.id, true, actorOf(admin));
    await setSeniorStylist(stylist.id, true, actorOf(admin)); // repeat = no-op, one audit row
    expect(await db.auditLog.count({ where: { action: "user.senior_changed", targetId: stylist.id } })).toBe(1);
    const v = await validateSessionToken((await createSession(stylist.id)).token);
    expect(v?.user.isSeniorStylist).toBe(true);
    await changeRole(stylist.id, "CUSTOMER", actorOf(admin));
    expect((await db.user.findUniqueOrThrow({ where: { id: stylist.id } })).isSeniorStylist).toBe(false);
  });

  it("only an admin can call the action; a stylist (even a senior one) cannot promote anyone", async () => {
    const senior = await mkUser("STYLIST", { isSeniorStylist: true });
    const other = await mkUser("STYLIST");
    await loginAs(senior);
    await expect(actions.setSeniorAction(undefined, fd({ id: other.id, senior: "on" }))).rejects.toThrow();
    expect((await db.user.findUniqueOrThrow({ where: { id: other.id } })).isSeniorStylist).toBe(false);
  });
});
