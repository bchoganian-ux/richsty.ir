import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-content-"));
process.env.UPLOAD_DIR = uploadDir;

let sessionToken: string | undefined;
let headerIp = "203.0.113.7";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sessionToken ? { value: sessionToken } : undefined), set() {}, delete() {} }),
  headers: async () => new Headers({ "x-forwarded-for": headerIp }),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/auth/guard";
import { parseMarkdown, markdownToText } from "@/lib/cms/markdown";
import { RichText } from "@/components/content/rich-text";
import { badgeSchema, contactSchema, homeSectionSchema, pageSchema, slugSchema, splitList, teamMemberSchema } from "@/lib/cms/content-schema";
import { createPage, deletePage, hashIp, updatePage, createTeamMember, moveHomeSection, createHomeSection } from "@/lib/cms/content-service";
import { CmsError } from "@/lib/cms/service";
import { getLegalLinks, getPublishedBadges, getPublishedPage, getPublishedTeam, getHomeSections, listPublishedPagesForSitemap } from "@/lib/cms/content-queries";
import * as actions from "@/lib/cms/content-actions";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { resetDb } from "../support/reset";

afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  sessionToken = undefined;
  headerIp = "203.0.113.7";
  delete process.env.IP_HASH_SALT;
  await resetDb();
});

async function userWithRole(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", phone: string) {
  return db.user.create({ data: { name: `${role} name`, phone, email: `${phone}@example.test`, passwordHash: await hashPassword("a-long-password"), role } });
}
async function loginAs(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", phone = "09120000009") {
  const u = await userWithRole(role, phone);
  sessionToken = (await createSession(u.id)).token;
  return u;
}
const actor = async () => ({ id: (await userWithRole("SUPER_ADMIN", "09120000001")).id });
function fd(entries: Record<string, string | File>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}
const pngFile = async () => new File([new Uint8Array(await sharp({ create: { width: 50, height: 50, channels: 3, background: "#333" } }).png().toBuffer())], "a.png", { type: "image/png" });

describe("page body rendering (limited Markdown)", () => {
  const html = (src: string) => renderToStaticMarkup(createElement(RichText, { source: src }));

  it("escapes HTML and scripts instead of rendering them", () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n**<b>bold</b>**');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<b>");
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("drops unsafe link targets but keeps their text", () => {
    const out = html("[a](javascript:alert(1)) [b](//evil.example) [c](data:text/html,x) [d](http://plain.example) [ok](/about) [ext](https://example.com)");
    expect(out).not.toMatch(/href="(javascript:|\/\/|data:|http:)/);
    expect(out).toContain('href="/about"');
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    for (const t of ["a", "b", "c", "d"]) expect(out).toContain(t);
  });

  it("parses headings (h1 demoted to h2), lists and paragraphs", () => {
    const blocks = parseMarkdown("# Title\n## Sub\n### Small\n- one\n- two\n1. first\ntext line\nsecond line\n\nnext para");
    expect(blocks.map((b) => b.t)).toEqual(["h2", "h2", "h3", "ul", "ol", "p", "p"]);
    expect(html("# Top")).toMatch(/^<div[^>]*><h2/);
    expect(markdownToText("## Hi\n- **x** [y](/z)")).toBe("Hi x y");
  });
});

describe("content validation", () => {
  it("slugs: lowercase latin, reserved names rejected", () => {
    expect(slugSchema.parse(" Terms-Of-Use ")).toBe("terms-of-use");
    for (const bad of ["admin", "about", "a", "with space", "../x", "تست", "a--b", "-a"]) expect(slugSchema.safeParse(bad).success).toBe(false);
  });
  it("page kind is LEGAL or CUSTOM only for created pages; body length limited", () => {
    const base = { title: "عنوان", slug: "terms", body: "", isPublished: true, seoTitle: "", seoDescription: "" };
    expect(pageSchema.safeParse({ ...base, kind: "LEGAL" }).success).toBe(true);
    expect(pageSchema.safeParse({ ...base, kind: "ABOUT" }).success).toBe(false);
    expect(pageSchema.safeParse({ ...base, kind: "LEGAL", body: "x".repeat(20001) }).success).toBe(false);
  });
  it("home section CTA: safe href, label and href together", () => {
    const base = { type: "CTA", title: "t", subtitle: "", body: "", isActive: true };
    expect(homeSectionSchema.safeParse({ ...base, ctaLabel: "برو", ctaHref: "/register" }).success).toBe(true);
    expect(homeSectionSchema.safeParse({ ...base, ctaLabel: "برو", ctaHref: "javascript:alert(1)" }).success).toBe(false);
    expect(homeSectionSchema.safeParse({ ...base, ctaLabel: "برو", ctaHref: "" }).success).toBe(false);
    expect(homeSectionSchema.safeParse({ ...base, type: "UNKNOWN", ctaLabel: "", ctaHref: "" }).success).toBe(false);
  });
  it("badge links are https only; team specialties limited", () => {
    expect(badgeSchema.safeParse({ title: "اینماد", linkUrl: "https://trustseal.enamad.ir/?id=1", isPublished: true }).success).toBe(true);
    for (const bad of ["http://x.ir", "javascript:alert(1)", "//x.ir"]) expect(badgeSchema.safeParse({ title: "اینماد", linkUrl: bad, isPublished: true }).success).toBe(false);
    expect(splitList("رنگ، کوتاهی,  ,اصلاح")).toEqual(["رنگ", "کوتاهی", "اصلاح"]);
    const member = { displayName: "نام", title: "", bio: "", userId: "", isPublished: true };
    expect(teamMemberSchema.safeParse({ ...member, specialties: Array(11).fill("x") }).success).toBe(false);
  });
  it("contact form: Iranian mobile (Persian digits ok), message length", () => {
    expect(contactSchema.parse({ name: "سارا", phone: "۰۹۱۲۱۲۳۴۵۶۷", message: "سلام، وقت دارید؟" }).phone).toBe("09121234567");
    expect(contactSchema.safeParse({ name: "سارا", phone: "02112345678", message: "سلام، وقت دارید؟" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "سارا", phone: "09121234567", message: "کوتاه" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "سارا", phone: "09121234567", message: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("content service and public queries", () => {
  it("only published pages are public; system pages keep slug and cannot be deleted", async () => {
    const a = await actor();
    const about = await db.page.create({ data: { slug: "about", kind: "ABOUT", title: "درباره", body: "x", isPublished: false } });
    expect(await getPublishedPage("about")).toBeNull();
    await updatePage(about.id, { title: "درباره ما", body: "متن", isPublished: true, seoTitle: null, seoDescription: null, slug: "hacked", kind: "CUSTOM" }, a);
    const after = await db.page.findUniqueOrThrow({ where: { id: about.id } });
    expect(after).toMatchObject({ slug: "about", kind: "ABOUT", isPublished: true });
    await expect(deletePage(about.id, a)).rejects.toThrow(CmsError);

    const terms = await createPage({ title: "قوانین", slug: "terms", kind: "LEGAL" }, a);
    expect(terms.isPublished).toBe(false);
    await expect(createPage({ title: "دوباره", slug: "terms", kind: "CUSTOM" }, a)).rejects.toThrow(CmsError);
    expect(await getLegalLinks()).toEqual([]);
    await updatePage(terms.id, { title: "قوانین", slug: "terms", kind: "LEGAL", body: "b", isPublished: true, seoTitle: null, seoDescription: null }, a);
    expect(await getLegalLinks()).toEqual([{ slug: "terms", title: "قوانین" }]);
    expect((await listPublishedPagesForSitemap()).map((p) => p.slug).sort()).toEqual(["about", "terms"]);
    await deletePage(terms.id, a);
    expect(await db.auditLog.count({ where: { action: { startsWith: "cms.page_" } } })).toBe(4);
  });

  it("public team data never includes phone, email or the linked account", async () => {
    const a = await actor();
    const stylist = await userWithRole("STYLIST", "09120000005");
    const customer = await userWithRole("CUSTOMER", "09120000006");
    await expect(createTeamMember({ displayName: "x", title: null, bio: null, specialties: [], userId: customer.id, isPublished: true }, null, a)).rejects.toThrow(CmsError);
    await createTeamMember({ displayName: "مریم", title: "آرایشگر", bio: "معرفی", specialties: ["رنگ"], userId: stylist.id, isPublished: true }, { file: await pngFile(), alt: "عکس مریم" }, a);
    await createTeamMember({ displayName: "پیش‌نویس", title: null, bio: null, specialties: [], userId: null, isPublished: false }, null, a);
    await expect(createTeamMember({ displayName: "دوباره", title: null, bio: null, specialties: [], userId: stylist.id, isPublished: true }, null, a)).rejects.toThrow(CmsError);
    const team = await getPublishedTeam();
    expect(team).toHaveLength(1);
    expect(Object.keys(team[0]).sort()).toEqual(["bio", "displayName", "id", "photo", "specialties", "title"]);
    const json = JSON.stringify(team);
    for (const secret of [stylist.phone, stylist.email!, stylist.id, "passwordHash"]) expect(json).not.toContain(secret);
    expect(team[0].photo).toMatchObject({ alt: "عکس مریم", url: expect.stringMatching(/^\/media\/[a-f0-9]{32}\.webp$/) });
  });

  it("badges are public only when published; home sections reorder", async () => {
    const a = await actor();
    await loginAs("SUPER_ADMIN");
    expect(await actions.createBadgeAction(undefined, fd({ title: "نماد", linkUrl: "https://example.com/verify", image: await pngFile(), imageAlt: "نماد اعتماد" }))).toMatchObject({ success: expect.any(String) });
    expect(await getPublishedBadges()).toEqual([]);
    const badge = await db.trustBadge.findFirstOrThrow();
    await actions.updateBadgeAction(undefined, fd({ id: badge.id, title: "نماد", linkUrl: "https://example.com/verify", isPublished: "on" }));
    expect(await getPublishedBadges()).toMatchObject([{ title: "نماد", alt: "نماد اعتماد", linkUrl: "https://example.com/verify" }]);
    const missing = await actions.createBadgeAction(undefined, fd({ title: "بدون تصویر" }));
    expect(missing?.fieldErrors?.image).toBeTruthy();

    const s1 = await createHomeSection({ type: "HERO", title: "a", subtitle: null, body: null, ctaLabel: null, ctaHref: null, isActive: true }, a);
    const s2 = await createHomeSection({ type: "INTRO", title: "b", subtitle: null, body: null, ctaLabel: null, ctaHref: null, isActive: false }, a);
    await createHomeSection({ type: "CTA", title: "c", subtitle: null, body: null, ctaLabel: null, ctaHref: null, isActive: true }, a);
    expect((await getHomeSections()).map((s) => s.title)).toEqual(["a", "c"]);
    await moveHomeSection(s2.id, "up", a);
    await moveHomeSection(s1.id, "down", a);
    expect((await db.homeSection.findMany({ orderBy: { sortOrder: "asc" } })).map((s) => s.title)).toEqual(["b", "c", "a"]);
  });

  it("IP hash only with a salt", () => {
    expect(hashIp("1.2.3.4")).toBeNull();
    process.env.IP_HASH_SALT = "test-salt";
    expect(hashIp("1.2.3.4")).toMatch(/^[a-f0-9]{64}$/);
    expect(hashIp("1.2.3.4")).not.toBe(hashIp("1.2.3.5"));
  });
});

describe("content admin actions authorization", () => {
  const calls: Record<string, () => Promise<unknown>> = {
    createPageAction: () => actions.createPageAction(undefined, fd({ title: "x1", slug: "x1", kind: "CUSTOM" })),
    updatePageAction: () => actions.updatePageAction(undefined, fd({ id: "x", title: "x1", slug: "x1", kind: "CUSTOM" })),
    deletePageAction: () => actions.deletePageAction(fd({ id: "x" })),
    createHomeSectionAction: () => actions.createHomeSectionAction(undefined, fd({ type: "INTRO", title: "x" })),
    updateHomeSectionAction: () => actions.updateHomeSectionAction(undefined, fd({ id: "x", type: "INTRO", title: "x" })),
    deleteHomeSectionAction: () => actions.deleteHomeSectionAction(fd({ id: "x" })),
    moveHomeSectionAction: () => actions.moveHomeSectionAction(fd({ id: "x", direction: "up" })),
    createTeamMemberAction: () => actions.createTeamMemberAction(undefined, fd({ displayName: "xx" })),
    updateTeamMemberAction: () => actions.updateTeamMemberAction(undefined, fd({ id: "x", displayName: "xx" })),
    deleteTeamMemberAction: () => actions.deleteTeamMemberAction(fd({ id: "x" })),
    moveTeamMemberAction: () => actions.moveTeamMemberAction(fd({ id: "x", direction: "up" })),
    createBadgeAction: () => actions.createBadgeAction(undefined, fd({ title: "xx" })),
    updateBadgeAction: () => actions.updateBadgeAction(undefined, fd({ id: "x", title: "xx" })),
    deleteBadgeAction: () => actions.deleteBadgeAction(fd({ id: "x" })),
    moveBadgeAction: () => actions.moveBadgeAction(fd({ id: "x", direction: "up" })),
    setMessageHandledAction: () => actions.setMessageHandledAction(fd({ id: "x", handled: "1" })),
  };
  for (const [name, call] of Object.entries(calls)) {
    it(`${name} rejects guests, customers and stylists without writing`, async () => {
      await expect(call()).rejects.toThrow(ForbiddenError);
      await loginAs("CUSTOMER", "09120000002");
      await expect(call()).rejects.toThrow(ForbiddenError);
      await loginAs("STYLIST", "09120000003");
      await expect(call()).rejects.toThrow(ForbiddenError);
      for (const n of [db.page.count(), db.homeSection.count(), db.teamMember.count(), db.trustBadge.count(), db.upload.count()]) expect(await n).toBe(0);
      expect(await db.auditLog.count({ where: { action: { startsWith: "cms." } } })).toBe(0);
    });
  }

  it("admin creates a page (redirect to editor) and system pages cannot be deleted via the action", async () => {
    await loginAs("SUPER_ADMIN");
    await expect(actions.createPageAction(undefined, fd({ title: "صفحه", slug: "my-page", kind: "CUSTOM" }))).rejects.toThrow(/REDIRECT:\/admin\/pages\//);
    const bad = await actions.createPageAction(undefined, fd({ title: "صفحه", slug: "admin", kind: "CUSTOM" }));
    expect(bad?.fieldErrors?.slug).toBeTruthy();
    const about = await db.page.create({ data: { slug: "about", kind: "ABOUT", title: "درباره", body: "" } });
    await actions.deletePageAction(fd({ id: about.id }));
    expect(await db.page.count({ where: { id: about.id } })).toBe(1);
  });
});

describe("public contact form", () => {
  const valid = { name: "سارا", phone: "09121234567", message: "سلام، برای پنجشنبه وقت دارید؟" };

  it("stores a valid message (no IP stored without salt) and validates input", async () => {
    const bad = await actions.submitContactAction(undefined, fd({ name: "", phone: "123", message: "x" }));
    expect(Object.keys(bad?.fieldErrors ?? {}).sort()).toEqual(["message", "name", "phone"]);
    expect(bad?.values?.phone).toBe("123");
    expect(await actions.submitContactAction(undefined, fd(valid))).toMatchObject({ success: expect.any(String) });
    const m = await db.contactMessage.findFirstOrThrow();
    expect(m).toMatchObject({ name: "سارا", phone: "09121234567", handled: false, ipHash: null });
  });

  it("honeypot submissions report success but store nothing", async () => {
    expect(await actions.submitContactAction(undefined, fd({ ...valid, website: "http://spam.example" }))).toMatchObject({ success: expect.any(String) });
    expect(await db.contactMessage.count()).toBe(0);
  });

  it("is rate limited per IP (5 per hour)", async () => {
    for (let i = 0; i < 5; i++) expect(await actions.submitContactAction(undefined, fd(valid))).toMatchObject({ success: expect.any(String) });
    expect((await actions.submitContactAction(undefined, fd(valid)))?.error).toMatch(/زیاد/);
    headerIp = "198.51.100.9";
    expect(await actions.submitContactAction(undefined, fd(valid))).toMatchObject({ success: expect.any(String) });
    expect(await db.contactMessage.count()).toBe(6);
  });

  it("admin marks a message handled (audited)", async () => {
    const admin = await loginAs("SUPER_ADMIN");
    await actions.submitContactAction(undefined, fd(valid));
    const m = await db.contactMessage.findFirstOrThrow();
    await actions.setMessageHandledAction(fd({ id: m.id, handled: "1" }));
    expect(await db.contactMessage.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({ handled: true, handledById: admin.id });
    expect(await db.auditLog.count({ where: { action: "contact.message_handled" } })).toBe(1);
  });
});

describe("sitemap and robots", () => {
  it("sitemap lists only published pages at their public paths", async () => {
    await db.page.createMany({
      data: [
        { slug: "about", kind: "ABOUT", title: "a", body: "", isPublished: true },
        { slug: "contact", kind: "CONTACT", title: "c", body: "", isPublished: false },
        { slug: "terms", kind: "LEGAL", title: "t", body: "", isPublished: true },
        { slug: "secret-draft", kind: "CUSTOM", title: "d", body: "", isPublished: false },
      ],
    });
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(urls).toEqual(expect.arrayContaining(["/", "/team", "/about", "/p/terms"]));
    expect(urls).not.toContain("/contact");
    expect(urls.join(" ")).not.toContain("secret-draft");
  });
  it("robots disallows private areas", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules[0] : rules).disallow;
    expect(disallow).toEqual(expect.arrayContaining(["/admin", "/account", "/stylist", "/login", "/register"]));
  });
});
