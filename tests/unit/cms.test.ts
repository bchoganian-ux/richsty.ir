import { beforeEach, describe, expect, it, vi } from "vitest";

// Server actions read cookies/headers and clear Next caches; stub those outside Next.
let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sessionToken ? { value: sessionToken } : undefined), set() {}, delete() {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/auth/guard";
import {
  isHttpsUrl,
  isSafeMenuHref,
  MAX_MENU_ITEMS,
  menuItemSchema,
  settingsFromForm,
  siteSettingsSchema,
} from "@/lib/cms/schema";
import { createMenuItem, deleteMenuItem, moveMenuItem, saveSiteSettings, updateMenuItem, CmsError } from "@/lib/cms/service";
import { loadMenu, loadSiteSettings } from "@/lib/cms/queries";
import {
  createMenuItemAction,
  deleteMenuItemAction,
  moveMenuItemAction,
  updateMenuItemAction,
  updateSettingsAction,
} from "@/lib/cms/actions";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  sessionToken = undefined;
  await resetDb();
});

async function userWithRole(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", phone: string) {
  return db.user.create({ data: { name: role, phone, passwordHash: await hashPassword("a-long-password"), role } });
}
async function loginAs(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", phone = "09120000009") {
  const u = await userWithRole(role, phone);
  sessionToken = (await createSession(u.id)).token;
  return u;
}

const validSettings = {
  businessName: "ریچ استایل",
  tagline: "سالن",
  phone: "",
  email: "",
  address: "",
  footerText: "",
  seoTitle: "",
  seoDescription: "",
  workingHours: [],
  socialLinks: [],
};

function fd(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

describe("menu href validation", () => {
  it.each(["/", "/about", "/blog?page=2", "/services#hair", "https://instagram.com/richstyle", "https://example.com"])("accepts %s", (v) => {
    expect(isSafeMenuHref(v)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://example.com",
    "//evil.example",
    "/\\evil.example",
    "vbscript:x",
    "mailto:a@b.c",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://",
    "/a b",
    " /about",
    "/about\n",
    "about",
    "",
  ])("rejects %j", (v) => {
    expect(isSafeMenuHref(v)).toBe(false);
  });

  it("social links accept https only", () => {
    expect(isHttpsUrl("https://t.me/x")).toBe(true);
    expect(isHttpsUrl("http://t.me/x")).toBe(false);
    expect(isHttpsUrl("/relative")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
  });

  it("menuItemSchema trims, validates location and rejects unsafe links", () => {
    const ok = menuItemSchema.safeParse({ location: "HEADER", label: "  درباره ما ", href: " /about ", isActive: true, openInNewTab: false });
    expect(ok.success && ok.data).toMatchObject({ label: "درباره ما", href: "/about" });
    expect(menuItemSchema.safeParse({ location: "SIDEBAR", label: "x", href: "/", isActive: true, openInNewTab: false }).success).toBe(false);
    expect(menuItemSchema.safeParse({ location: "FOOTER", label: "x", href: "javascript:alert(1)", isActive: true, openInNewTab: false }).success).toBe(false);
    expect(menuItemSchema.safeParse({ location: "FOOTER", label: "x".repeat(61), href: "/", isActive: true, openInNewTab: false }).success).toBe(false);
  });
});

describe("site settings schema", () => {
  it("normalizes phone (Persian digits, +98) and empty optional fields to null", () => {
    const r = siteSettingsSchema.parse({ ...validSettings, phone: "۰۲۱-۱۲۳۴ ۵۶۷۸", email: " Info@Example.COM " });
    expect(r.phone).toBe("02112345678");
    expect(r.email).toBe("info@example.com");
    expect(r.address).toBeNull();
    expect(siteSettingsSchema.parse({ ...validSettings, phone: "+989121234567" }).phone).toBe("09121234567");
  });

  it("rejects bad phone, email, long text and missing name", () => {
    expect(siteSettingsSchema.safeParse({ ...validSettings, phone: "12345" }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ ...validSettings, email: "not-an-email" }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ ...validSettings, seoTitle: "x".repeat(71) }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ ...validSettings, businessName: " " }).success).toBe(false);
  });

  it("working hours: empty or exactly 7 ordered days, close after open unless closed", () => {
    const week = Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 6, open: "10:00", close: "20:00" }));
    expect(siteSettingsSchema.safeParse({ ...validSettings, workingHours: week }).success).toBe(true);
    expect(siteSettingsSchema.safeParse({ ...validSettings, workingHours: week.slice(0, 6) }).success).toBe(false);
    const bad = week.map((d) => (d.day === 2 ? { ...d, open: "21:00" } : d));
    expect(siteSettingsSchema.safeParse({ ...validSettings, workingHours: bad }).success).toBe(false);
    const closedOk = week.map((d) => (d.day === 2 ? { ...d, closed: true, open: "21:00" } : d));
    expect(siteSettingsSchema.safeParse({ ...validSettings, workingHours: closedOk }).success).toBe(true);
    expect(siteSettingsSchema.safeParse({ ...validSettings, workingHours: week.map((d) => ({ ...d, open: "25:00" })) }).success).toBe(false);
  });

  it("social links must be https", () => {
    expect(siteSettingsSchema.safeParse({ ...validSettings, socialLinks: [{ label: "IG", url: "https://instagram.com/x" }] }).success).toBe(true);
    expect(siteSettingsSchema.safeParse({ ...validSettings, socialLinks: [{ label: "IG", url: "http://instagram.com/x" }] }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ ...validSettings, socialLinks: [{ label: "IG", url: "javascript:alert(1)" }] }).success).toBe(false);
  });

  it("settingsFromForm skips empty social rows and hours when disabled", () => {
    const input = settingsFromForm(fd({ businessName: "x", "social.0.label": "", "social.0.url": "", "social.2.label": "IG", "social.2.url": "https://a.b", "hours.0.open": "10:00" }));
    expect(input.socialLinks).toEqual([{ label: "IG", url: "https://a.b" }]);
    expect(input.workingHours).toEqual([]);
  });
});

describe("CMS service", () => {
  it("saves settings (upsert), records editor and audit log", async () => {
    const admin = await userWithRole("SUPER_ADMIN", "09120000001");
    expect((await loadSiteSettings()).businessName).toBe("ریچ استایل"); // defaults before first save
    await saveSiteSettings(siteSettingsSchema.parse({ ...validSettings, businessName: "سالن تست", phone: "02112345678" }), { id: admin.id });
    await saveSiteSettings(siteSettingsSchema.parse({ ...validSettings, businessName: "سالن تست ۲", phone: "02112345678" }), { id: admin.id });
    const s = await loadSiteSettings();
    expect(s).toMatchObject({ businessName: "سالن تست ۲", phone: "02112345678" });
    expect(await db.siteSetting.count()).toBe(1);
    expect((await db.siteSetting.findFirstOrThrow()).updatedById).toBe(admin.id);
    const logs = await db.auditLog.findMany({ where: { action: "cms.settings_updated" }, orderBy: { createdAt: "asc" } });
    expect(logs).toHaveLength(2);
    expect(logs[1].meta).toEqual({ changed: ["businessName"] });
  });

  it("creates items in order, moves, edits, deletes; public menu shows only active items", async () => {
    const admin = await userWithRole("SUPER_ADMIN", "09120000001");
    const a = await createMenuItem({ location: "HEADER", label: "A", href: "/a", isActive: true, openInNewTab: false }, { id: admin.id });
    const b = await createMenuItem({ location: "HEADER", label: "B", href: "/b", isActive: true, openInNewTab: false }, { id: admin.id });
    await createMenuItem({ location: "HEADER", label: "C", href: "/c", isActive: false, openInNewTab: false }, { id: admin.id });
    expect((await loadMenu("HEADER")).map((i) => i.label)).toEqual(["A", "B"]);

    await moveMenuItem(b.id, "up", { id: admin.id });
    expect((await loadMenu("HEADER")).map((i) => i.label)).toEqual(["B", "A"]);
    await moveMenuItem(b.id, "up", { id: admin.id }); // already first: no change
    expect((await loadMenu("HEADER")).map((i) => i.label)).toEqual(["B", "A"]);

    await updateMenuItem(a.id, { location: "FOOTER", label: "A2", href: "https://example.com", isActive: true, openInNewTab: true }, { id: admin.id });
    expect((await loadMenu("HEADER")).map((i) => i.label)).toEqual(["B"]);
    expect(await loadMenu("FOOTER")).toEqual([expect.objectContaining({ label: "A2", openInNewTab: true })]);

    await deleteMenuItem(a.id, { id: admin.id });
    expect(await loadMenu("FOOTER")).toEqual([]);
    const actions = (await db.auditLog.findMany({ select: { action: true } })).map((l) => l.action).sort();
    expect(actions).toEqual(["cms.menu_created", "cms.menu_created", "cms.menu_created", "cms.menu_deleted", "cms.menu_reordered", "cms.menu_reordered", "cms.menu_updated"]);
  });

  it("limits the number of items per menu and rejects unknown ids", async () => {
    const admin = await userWithRole("SUPER_ADMIN", "09120000001");
    await db.menuItem.createMany({ data: Array.from({ length: MAX_MENU_ITEMS }, (_, i) => ({ location: "FOOTER" as const, label: `L${i}`, href: "/", sortOrder: i })) });
    await expect(createMenuItem({ location: "FOOTER", label: "x", href: "/", isActive: true, openInNewTab: false }, { id: admin.id })).rejects.toThrow(CmsError);
    await expect(updateMenuItem("missing", { location: "FOOTER", label: "x", href: "/", isActive: true, openInNewTab: false }, { id: admin.id })).rejects.toThrow(CmsError);
  });
});

describe("CMS server actions authorization", () => {
  const calls: Record<string, () => Promise<unknown>> = {
    updateSettingsAction: () => updateSettingsAction(undefined, fd({ businessName: "هک شده", tagline: "x" })),
    createMenuItemAction: () => createMenuItemAction(undefined, fd({ location: "HEADER", label: "x", href: "/x", isActive: "on" })),
    updateMenuItemAction: () => updateMenuItemAction(undefined, fd({ id: "x", location: "HEADER", label: "x", href: "/x" })),
    deleteMenuItemAction: () => deleteMenuItemAction(fd({ id: "x" })),
    moveMenuItemAction: () => moveMenuItemAction(fd({ id: "x", direction: "up" })),
  };

  for (const [name, call] of Object.entries(calls)) {
    it(`${name} rejects guests, customers and stylists without writing`, async () => {
      await expect(call()).rejects.toThrow(ForbiddenError);
      await loginAs("CUSTOMER", "09120000002");
      await expect(call()).rejects.toThrow(ForbiddenError);
      await loginAs("STYLIST", "09120000003");
      await expect(call()).rejects.toThrow(ForbiddenError);
      expect(await db.siteSetting.count()).toBe(0);
      expect(await db.menuItem.count()).toBe(0);
      expect(await db.auditLog.count({ where: { action: { startsWith: "cms." } } })).toBe(0);
    });
  }

  it("admin can save settings and create a menu item through the actions", async () => {
    await loginAs("SUPER_ADMIN");
    expect(await updateSettingsAction(undefined, fd({ businessName: "سالن ادمین", tagline: "شعار" }))).toMatchObject({ success: expect.any(String) });
    expect((await loadSiteSettings()).businessName).toBe("سالن ادمین");
    expect(await createMenuItemAction(undefined, fd({ location: "HEADER", label: "تماس", href: "/contact", isActive: "on" }))).toMatchObject({ success: expect.any(String) });
    const bad = await createMenuItemAction(undefined, fd({ location: "HEADER", label: "x", href: "javascript:alert(1)" }));
    expect(bad?.fieldErrors?.href).toBeTruthy();
    expect(await db.menuItem.count()).toBe(1);
  });

  it("maps nested field errors to form field names", async () => {
    await loginAs("SUPER_ADMIN");
    const r = await updateSettingsAction(undefined, fd({ businessName: "x1", tagline: "t1", "social.0.label": "IG", "social.0.url": "http://x.com" }));
    expect(r?.fieldErrors).toHaveProperty("social.0.url");
  });
});
