import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, hashToken, invalidateSession, validateSessionToken, SESSION_TTL_MS } from "@/lib/auth/session";
import { dashboardPathFor, hasRole } from "@/lib/auth/roles";
import { rateLimit } from "@/lib/rate-limit";
import { resetDb } from "../support/reset";

async function makeUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER" = "CUSTOMER", phone = "09120000001") {
  return db.user.create({ data: { name: "Test", phone, passwordHash: await hashPassword("a-long-password"), role } });
}

beforeEach(resetDb);

describe("password hashing", () => {
  it("stores argon2id hashes, never plaintext, and verifies correctly", async () => {
    const h = await hashPassword("a-long-password");
    expect(h).toMatch(/^\$argon2id\$/);
    expect(h).not.toContain("a-long-password");
    expect(await verifyPassword(h, "a-long-password")).toBe(true);
    expect(await verifyPassword(h, "wrong-password")).toBe(false);
    expect(await verifyPassword("not-a-hash", "x")).toBe(false);
  });
});

describe("sessions", () => {
  it("stores only the token hash and validates the raw token", async () => {
    const u = await makeUser();
    const { token } = await createSession(u.id);
    const row = await db.session.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.id).toBe(hashToken(token));
    expect(row.id).not.toBe(token);
    const v = await validateSessionToken(token);
    expect(v?.user.id).toBe(u.id);
    expect(v?.user).not.toHaveProperty("passwordHash");
  });

  it("rejects unknown, empty and oversized tokens", async () => {
    expect(await validateSessionToken("nope")).toBeNull();
    expect(await validateSessionToken("")).toBeNull();
    expect(await validateSessionToken("x".repeat(500))).toBeNull();
  });

  it("rejects and deletes expired sessions", async () => {
    const u = await makeUser();
    const { token } = await createSession(u.id);
    await db.session.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await validateSessionToken(token)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("renews sessions that are close to expiry", async () => {
    const u = await makeUser();
    const { token } = await createSession(u.id);
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() + 24 * 3600 * 1000) } });
    const v = await validateSessionToken(token);
    expect(v?.renewed).toBe(true);
    expect(v!.expiresAt.getTime()).toBeGreaterThan(Date.now() + SESSION_TTL_MS - 60_000);
  });

  it("rejects sessions of deactivated or soft-deleted users", async () => {
    const a = await makeUser("CUSTOMER", "09120000001");
    const b = await makeUser("CUSTOMER", "09120000002");
    const ta = (await createSession(a.id)).token;
    const tb = (await createSession(b.id)).token;
    await db.user.update({ where: { id: a.id }, data: { status: "INACTIVE" } });
    await db.user.update({ where: { id: b.id }, data: { deletedAt: new Date() } });
    expect(await validateSessionToken(ta)).toBeNull();
    expect(await validateSessionToken(tb)).toBeNull();
  });

  it("logout invalidates the session", async () => {
    const u = await makeUser();
    const { token } = await createSession(u.id);
    await invalidateSession(token);
    expect(await validateSessionToken(token)).toBeNull();
  });
});

describe("roles", () => {
  it("routes each role to its own dashboard", () => {
    expect(dashboardPathFor("SUPER_ADMIN")).toBe("/admin");
    expect(dashboardPathFor("STYLIST")).toBe("/stylist");
    expect(dashboardPathFor("CUSTOMER")).toBe("/account");
  });
  it("hasRole only allows listed roles", () => {
    expect(hasRole("CUSTOMER", ["SUPER_ADMIN"])).toBe(false);
    expect(hasRole("SUPER_ADMIN", ["SUPER_ADMIN"])).toBe(true);
    expect(hasRole(null, ["CUSTOMER"])).toBe(false);
  });
});

describe("rate limit", () => {
  it("blocks after the limit and resets after the window", async () => {
    for (let i = 0; i < 3; i++) expect((await rateLimit("t:k", 3, 60_000)).ok).toBe(true);
    expect((await rateLimit("t:k", 3, 60_000)).ok).toBe(false);
    await db.rateLimit.update({ where: { key: "t:k" }, data: { resetAt: new Date(Date.now() - 1) } });
    expect((await rateLimit("t:k", 3, 60_000)).ok).toBe(true);
  });
  it("counts concurrent hits atomically", async () => {
    await Promise.all(Array.from({ length: 10 }, () => rateLimit("t:c", 100, 60_000)));
    expect((await db.rateLimit.findUniqueOrThrow({ where: { key: "t:c" } })).count).toBe(10);
  });
});
