import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-portfolio-"));
process.env.UPLOAD_DIR = uploadDir;

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { privateUploadDir, publicUploadDir, readPublicMedia, saveImageUpload } from "@/lib/uploads/service";
import * as pf from "@/lib/portfolio/service";
import { getPublicPortfolioItem, listPublicPortfolio } from "@/lib/portfolio/queries";
import * as blog from "@/lib/blog/service";
import { RichText } from "@/components/content/rich-text";
import { resetDb } from "../support/reset";

afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function mk(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", name?: string) {
  const u = await db.user.create({ data: { name: name ?? `${role} ${++seq}`, phone: `0919${String(1000000 + ++seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null, phone: u.phone, name: u.name } as const;
}
const file = async (color: string) => new File([new Uint8Array(await sharp({ create: { width: 120, height: 120, channels: 3, background: color } }).jpeg().withMetadata({ exif: { IFD0: { Artist: "secret-customer" } } }).toBuffer())], "p.jpg", { type: "image/jpeg" });

/** A COMPLETED booking with a private BEFORE and AFTER photo. */
async function completedBooking(opts: { after?: boolean } = {}) {
  const admin = await mk("SUPER_ADMIN");
  const customer = await mk("CUSTOMER", "مشتری محرمانه");
  const stylist = await mk("STYLIST");
  const b = await db.booking.create({ data: { customerId: customer.id, stylistId: stylist.id, itemName: "رنگ مو", startsAt: new Date(), endsAt: new Date(), durationMin: 60, priceRials: 1n, status: "COMPLETED", customerNote: "یادداشت خصوصی" } });
  const before = await saveImageUpload(await file("#111"), "قبل", customer, { visibility: "PRIVATE" });
  await db.bookingPhoto.create({ data: { bookingId: b.id, kind: "BEFORE", uploadId: before.id, uploadedById: customer.id } });
  if (opts.after !== false) {
    const after = await saveImageUpload(await file("#eee"), "بعد", stylist, { visibility: "PRIVATE" });
    await db.bookingPhoto.create({ data: { bookingId: b.id, kind: "AFTER", uploadId: after.id, uploadedById: stylist.id } });
  }
  return { admin, customer, stylist, b, before };
}

describe("consent gating", () => {
  it("no consent → draft only, cannot be published, nothing public", async () => {
    const { admin, b } = await completedBooking();
    const e = (await pf.createDraftFromBooking(b.id))!;
    expect(e.status).toBe("DRAFT");
    await expect(pf.publishEntry(e.id, admin)).rejects.toThrow(/اجازه انتشار/);
    expect((await listPublicPortfolio()).items).toEqual([]);
    expect(await db.upload.count({ where: { visibility: "PUBLIC" } })).toBe(0);
  });

  it("INTERNAL_ONLY and CUSTOMER_VISIBLE consent never allow publishing", async () => {
    const { admin, customer, b } = await completedBooking();
    const e = (await pf.createDraftFromBooking(b.id))!;
    for (const scope of ["INTERNAL_ONLY", "CUSTOMER_VISIBLE"] as const) {
      await pf.setConsent(b.id, { scope, allowFaceVisible: true }, customer);
      await expect(pf.publishEntry(e.id, admin)).rejects.toThrow(/غیرعمومی/);
    }
  });

  it("PUBLIC consent + admin approval → public copies (new names, no metadata); payload has no customer data", async () => {
    const { admin, customer, b, before } = await completedBooking();
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    const e = (await pf.createDraftFromBooking(b.id))!;
    expect(e.status).toBe("DRAFT"); // auto-publish is off by default
    expect(await pf.publishEntry(e.id, admin)).toBe(true);
    const { items } = await listPublicPortfolio();
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0]).sort()).toEqual(["after", "before", "category", "completedAt", "description", "id", "serviceName", "stylistName"]);
    const json = JSON.stringify(items);
    for (const secret of [customer.name, customer.phone, customer.id, b.id, "یادداشت خصوصی", before.path]) expect(json).not.toContain(secret);
    const pubName = items[0].before.url.replace("/media/", "");
    expect(pubName).not.toBe(before.path);
    const buf = await readPublicMedia(pubName);
    expect(buf).not.toBeNull();
    expect((await sharp(buf!).metadata()).exif).toBeUndefined();
    expect(await readPublicMedia(before.path)).toBeNull(); // private original never public
    expect(await getPublicPortfolioItem(e.id)).not.toBeNull();
  });

  it("withdrawal unpublishes immediately (URL 404) but deletes nothing; a new PUBLIC consent lets the admin republish", async () => {
    const { admin, customer, b } = await completedBooking();
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    const e = (await pf.createDraftFromBooking(b.id))!;
    await pf.publishEntry(e.id, admin);
    const item = (await listPublicPortfolio()).items[0];
    const names = [item.before.url, item.after.url].map((u) => u.replace("/media/", ""));
    const pub = names.map((n) => path.join(publicUploadDir(), n));
    const hidden = names.map((n) => path.join(privateUploadDir(), n));
    expect(pub.every(existsSync)).toBe(true);
    const published = await db.portfolioEntry.findUniqueOrThrow({ where: { id: e.id } });
    const uploadsBefore = await db.upload.count();

    expect(await pf.withdrawConsent(b.id, customer)).toBe(true);
    const after = await db.portfolioEntry.findUniqueOrThrow({ where: { id: e.id } });
    // Record and copies kept, nothing deleted.
    expect(after).toMatchObject({ status: "WITHDRAWN", publicBeforeId: published.publicBeforeId, publicAfterId: published.publicAfterId });
    expect(await db.upload.count()).toBe(uploadsBefore);
    expect(await db.upload.count({ where: { id: { in: [published.publicBeforeId!, published.publicAfterId!] }, visibility: "PRIVATE" } })).toBe(2);
    // Not served any more, and the files left the public folder.
    for (const n of names) expect(await readPublicMedia(n)).toBeNull();
    expect(pub.some(existsSync)).toBe(false);
    expect(hidden.every(existsSync)).toBe(true);
    expect((await listPublicPortfolio()).items).toEqual([]);
    await expect(pf.publishEntry(e.id, admin)).rejects.toThrow(/لغو شده/);
    expect(await db.auditLog.count({ where: { action: "consent.withdrawn" } })).toBe(1);

    // Consent given again → entry back to UNPUBLISHED; publishing needs the admin and re-uses the same copies.
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    expect((await db.portfolioEntry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("UNPUBLISHED");
    expect((await listPublicPortfolio()).items).toEqual([]);
    expect(await pf.publishEntry(e.id, admin)).toBe(true);
    expect(await db.upload.count()).toBe(uploadsBefore);
    for (const n of names) expect(await readPublicMedia(n)).not.toBeNull();
    expect(pub.every(existsSync)).toBe(true);
    expect((await listPublicPortfolio()).items).toHaveLength(1);
  });

  it("admin unpublish hides the copies (404) without deleting them", async () => {
    const { admin, customer, b } = await completedBooking();
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    const e = (await pf.createDraftFromBooking(b.id))!;
    await pf.publishEntry(e.id, admin);
    const n = (await listPublicPortfolio()).items[0].before.url.replace("/media/", "");
    expect(await pf.unpublishEntry(e.id, admin)).toBe(true);
    expect(await readPublicMedia(n)).toBeNull();
    expect(existsSync(path.join(privateUploadDir(), n))).toBe(true);
    expect(await pf.publishEntry(e.id, admin)).toBe(true);
    expect(await readPublicMedia(n)).not.toBeNull();
  });

  it("lowering the scope takes a published entry down", async () => {
    const { admin, customer, b } = await completedBooking();
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    const e = (await pf.createDraftFromBooking(b.id))!;
    await pf.publishEntry(e.id, admin);
    await pf.setConsent(b.id, { scope: "CUSTOMER_VISIBLE", allowFaceVisible: false }, customer);
    expect((await db.portfolioEntry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("UNPUBLISHED");
    expect((await listPublicPortfolio()).items).toEqual([]);
  });

  it("only the booking's customer can grant or withdraw consent", async () => {
    const { b } = await completedBooking();
    const other = await mk("CUSTOMER");
    const stylist = await mk("STYLIST");
    await expect(pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: true }, other)).rejects.toThrow(/رزرو پیدا نشد/);
    await expect(pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: true }, stylist)).rejects.toThrow(pf.PortfolioError);
    await expect(pf.withdrawConsent(b.id, other)).rejects.toThrow(/رزرو پیدا نشد/);
    expect(await db.portfolioConsent.count()).toBe(0);
  });
});

describe("automatic drafts", () => {
  it("idempotent per booking (also in parallel); needs both photos and COMPLETED", async () => {
    const { b } = await completedBooking();
    const r = await Promise.all([1, 2, 3].map(() => pf.createDraftFromBooking(b.id)));
    expect(new Set(r.map((x) => x?.id)).size).toBe(1);
    expect(await db.portfolioEntry.count()).toBe(1);
    const { b: b2 } = await completedBooking({ after: false });
    expect(await pf.createDraftFromBooking(b2.id)).toBeNull();
    const { b: b3 } = await completedBooking();
    await db.booking.update({ where: { id: b3.id }, data: { status: "IN_PROGRESS" } });
    expect(await pf.createDraftFromBooking(b3.id)).toBeNull();
  });

  it("auto-publish (setting) publishes only when PUBLIC consent exists", async () => {
    const { admin, customer, b } = await completedBooking();
    await pf.savePortfolioSettings({ autoPublish: true, defaultDescription: "نمونه کار مجموعه" }, admin);
    const e = (await pf.createDraftFromBooking(b.id))!;
    expect(e.status).toBe("DRAFT"); // no consent yet
    expect(e.description).toBe("نمونه کار مجموعه");
    await pf.setConsent(b.id, { scope: "PUBLIC_PORTFOLIO", allowFaceVisible: false }, customer);
    expect((await db.portfolioEntry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("PUBLISHED");
  });

  it("manual entries need a consent declaration; delete removes public files", async () => {
    const admin = await mk("SUPER_ADMIN");
    await expect(pf.createManualEntry({ serviceName: "کوتاهی", categoryId: null, stylistId: null, description: null, declaration: "کوتاه", before: await file("#123"), after: await file("#456") }, admin)).rejects.toThrow(pf.PortfolioError);
    const e = await pf.createManualEntry({ serviceName: "کوتاهی", categoryId: null, stylistId: null, description: null, declaration: "رضایت کتبی مشتری در پرونده سالن موجود است", before: await file("#123"), after: await file("#456") }, admin);
    await pf.publishEntry(e.id, admin);
    expect(await db.upload.count({ where: { visibility: "PUBLIC" } })).toBe(2);
    await pf.deleteEntry(e.id, admin);
    expect(await db.upload.count()).toBe(0);
  });
});

describe("blog", () => {
  it("slugs are latin; drafts are never public; publish/unpublish toggles visibility", async () => {
    const admin = await mk("SUPER_ADMIN");
    expect(blog.blogSlugSchema.safeParse("مراقبت مو").success).toBe(false);
    expect(blog.blogSlugSchema.safeParse("hair-care-tips").success).toBe(true);
    const base = { title: "نکات مراقبت مو", slug: "hair-care", excerpt: null, body: "## مقدمه\nمتن کامل مقاله درباره مراقبت از مو.", categoryId: null, tagIds: [], seoTitle: null, seoDescription: null };
    const p = await blog.savePost(null, base, null, admin);
    await expect(blog.savePost(null, base, null, admin)).rejects.toThrow(/نامک/);
    expect(await blog.getPublicPost("hair-care")).toBeNull();
    await blog.setPostStatus(p.id, "PUBLISHED", admin);
    expect((await blog.getPublicPost("hair-care"))?.title).toBe("نکات مراقبت مو");
    expect((await blog.listPublicPosts({ page: 1 })).total).toBe(1);
    expect((await blog.listPublicPosts({ page: 1, search: "مراقبت" })).total).toBe(1);
    await blog.setPostStatus(p.id, "DRAFT", admin);
    expect(await blog.getPublicPost("hair-care")).toBeNull();
    await expect(blog.savePost(null, { ...base, slug: "x2" }, null, await mk("CUSTOMER"))).rejects.toThrow(blog.BlogError);
  });

  it("post body renders through the safe Markdown renderer (no raw HTML)", () => {
    const html = renderToStaticMarkup(createElement(RichText, { source: '<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))' }));
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
  });
});
