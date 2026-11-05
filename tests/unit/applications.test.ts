import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-apply-"));
process.env.UPLOAD_DIR = uploadDir;

import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { applicationSchema } from "@/lib/applications/schema";
import * as svc from "@/lib/applications/service";
import { readPrivateUpload } from "@/lib/uploads/service";
import { resetDb } from "../support/reset";

afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", extra: Record<string, unknown> = {}) {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0916${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role, ...extra } });
  return { id: u.id, ip: null };
}
async function services() {
  const a = await db.service.create({ data: { name: "کوتاهی", slug: "cut-a", priceRials: 1n, durationMin: 30 } });
  const b = await db.service.create({ data: { name: "رنگ", slug: "color-a", priceRials: 1n, durationMin: 60 } });
  const off = await db.service.create({ data: { name: "قدیمی", slug: "old-a", priceRials: 1n, durationMin: 60, isActive: false } });
  return { a, b, off };
}
const input = (serviceIds: string[], phone = "09170000001") =>
  applicationSchema.parse({ name: "علی متقاضی", phone, serviceIds, yearsExperience: "۸", description: "هشت سال سابقه در کوتاهی و رنگ مو، دارای مدرک فنی و حرفه‌ای." });
const png = async () => new File([new Uint8Array(await sharp({ create: { width: 200, height: 200, channels: 3, background: "#456" } }).png().toBuffer())], "p.png", { type: "image/png" });

describe("cooperation requests", () => {
  it("validation: phone normalized, Persian digits, at least one specialty, description length", () => {
    expect(applicationSchema.parse({ name: "علی متقاضی", phone: "۰۹۱۷۰۰۰۰۰۰۱", serviceIds: ["x"], yearsExperience: "۱۲", description: "x".repeat(20) })).toMatchObject({ phone: "09170000001", yearsExperience: 12 });
    expect(applicationSchema.safeParse({ name: "علی", phone: "0917", serviceIds: [], yearsExperience: "-1", description: "کوتاه" }).success).toBe(false);
  });

  it("submit: only active services are kept; private photos; admins and senior stylists notified (not normal stylists)", async () => {
    const admin = await mkUser("SUPER_ADMIN");
    const senior = await mkUser("STYLIST", { isSeniorStylist: true });
    const normal = await mkUser("STYLIST");
    const { a, off } = await services();
    const app = await svc.createApplication(input([a.id, off.id]), [await png()], "1.2.3.4");
    expect(svc.specialtiesOf(app.specialties)).toEqual([{ id: a.id, name: "کوتاهی" }]);
    const photo = await db.stylistApplicationPhoto.findFirstOrThrow({ where: { applicationId: app.id }, include: { upload: true } });
    expect(photo.upload.visibility).toBe("PRIVATE");
    expect(await readPrivateUpload(photo.uploadId)).not.toBeNull();
    const notes = await db.notification.findMany({ where: { type: "application.new" } });
    expect(notes.map((n) => n.userId).sort()).toEqual([admin.id, senior.id].sort());
    expect(notes.find((n) => n.userId === senior.id)?.link).toBe(`/stylist/senior/applications/${app.id}`);
    expect(notes.some((n) => n.userId === normal.id)).toBe(false);
    // Photo access: reviewers only.
    expect(await svc.applicationPhotoForViewer(photo.id, senior.id)).toBe(photo.uploadId);
    expect(await svc.applicationPhotoForViewer(photo.id, normal.id)).toBeNull();
    await expect(svc.createApplication(input([a.id]), [await png(), await png(), await png(), await png()], null)).rejects.toThrow(/حداکثر/);
  });

  it("only admins and senior stylists decide; reject keeps a staff note; approved is final", async () => {
    const admin = await mkUser("SUPER_ADMIN");
    const senior = await mkUser("STYLIST", { isSeniorStylist: true });
    const normal = await mkUser("STYLIST");
    const customer = await mkUser("CUSTOMER");
    const { a } = await services();
    const app = await svc.createApplication(input([a.id]), [], null);
    for (const who of [normal, customer]) {
      await expect(svc.setApplicationStatus(app.id, "REJECTED", null, who)).rejects.toThrow(/اجازه/);
      await expect(svc.approveApplication(app.id, null, who)).rejects.toThrow(/اجازه/);
    }
    await svc.setApplicationStatus(app.id, "REJECTED", "سابقه کافی نیست", senior);
    expect(await db.stylistApplication.findUniqueOrThrow({ where: { id: app.id } })).toMatchObject({ status: "REJECTED", internalNote: "سابقه کافی نیست", decidedById: senior.id });
    await svc.setApplicationStatus(app.id, "REVIEWING", null, admin); // reopen
    await svc.approveApplication(app.id, null, admin);
    await expect(svc.setApplicationStatus(app.id, "REJECTED", null, admin)).rejects.toThrow(/تأیید شده/);
    await expect(svc.approveApplication(app.id, null, admin)).rejects.toThrow(/قبلاً/);
    expect(await db.auditLog.count({ where: { action: "application.status_changed", targetId: app.id } })).toBe(2);
  });

  it("approval by a senior stylist creates the STYLIST account (temp password, must change), services and an unpublished profile; then publish", async () => {
    const senior = await mkUser("STYLIST", { isSeniorStylist: true });
    const { a, b } = await services();
    const app = await svc.createApplication(input([a.id, b.id]), [], null);
    const r = await svc.approveApplication(app.id, "مصاحبه حضوری خوب بود", senior);
    const u = await db.user.findUniqueOrThrow({ where: { id: r.userId }, include: { stylistServices: true, teamMember: true } });
    expect(u).toMatchObject({ role: "STYLIST", phone: "09170000001", name: "علی متقاضی", mustChangePassword: true, isSeniorStylist: false });
    expect(await verifyPassword(u.passwordHash, r.tempPassword)).toBe(true);
    expect(u.passwordHash).not.toContain(r.tempPassword);
    expect(u.stylistServices.map((s) => s.serviceId).sort()).toEqual([a.id, b.id].sort());
    expect(u.teamMember).toMatchObject({ displayName: "علی متقاضی", isPublished: false, specialties: ["کوتاهی", "رنگ"] });
    expect(await db.auditLog.findFirst({ where: { action: "application.approved", targetId: app.id } })).toMatchObject({ actorId: senior.id });
    await svc.publishApplicationProfile(app.id, senior);
    expect((await db.teamMember.findUniqueOrThrow({ where: { userId: u.id } })).isPublished).toBe(true);
  });

  it("a phone that already has an account is refused and nothing is created; parallel approvals of the same phone: one wins", async () => {
    const admin = await mkUser("SUPER_ADMIN");
    const { a } = await services();
    await db.user.create({ data: { name: "قبلی", phone: "09170000009", passwordHash: "x", role: "CUSTOMER" } });
    const dup = await svc.createApplication(input([a.id], "09170000009"), [], null);
    await expect(svc.approveApplication(dup.id, null, admin)).rejects.toThrow(/حساب کاربری وجود دارد/);
    expect((await db.stylistApplication.findUniqueOrThrow({ where: { id: dup.id } })).status).toBe("NEW");
    expect(await db.user.count({ where: { phone: "09170000009" } })).toBe(1);

    const x = await svc.createApplication(input([a.id], "09170000010"), [], null);
    const y = await svc.createApplication(input([a.id], "09170000010"), [], null);
    const res = await Promise.allSettled([svc.approveApplication(x.id, null, admin), svc.approveApplication(y.id, null, admin)]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of res) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(svc.ApplicationError);
    expect(await db.user.count({ where: { phone: "09170000010" } })).toBe(1);
  });
});
