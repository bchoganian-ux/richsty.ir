import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const uploadDir = mkdtempSync(path.join(tmpdir(), "rs-catalog-"));
process.env.UPLOAD_DIR = uploadDir;

let sessionToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (sessionToken ? { value: sessionToken } : undefined), set() {}, delete() {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/auth/guard";
import { formatDuration, formatMoney, parseRials } from "@/lib/money";
import { packageSchema, productSchema, serviceCategorySchema, serviceSchema } from "@/lib/catalog/schema";
import * as svc from "@/lib/catalog/service";
import { getPublicPackage, getPublicProduct, getPublicService, getServiceCatalog, getShopCatalog } from "@/lib/catalog/queries";
import * as actions from "@/lib/catalog/actions";
import { resetDb } from "../support/reset";
import { packageDuration } from "@/lib/catalog/duration";
import { resolveItem } from "@/lib/booking/service";

afterAll(() => rmSync(uploadDir, { recursive: true, force: true }));
beforeEach(async () => {
  sessionToken = undefined;
  await resetDb();
});

let seq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER", extra: Record<string, unknown> = {}) {
  return db.user.create({ data: { name: `${role} ${++seq}`, phone: `0913${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role, ...extra } });
}
const actorOf = (u: { id: string }) => ({ id: u.id, ip: null });
function fd(entries: Record<string, string | string[] | File>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    if (Array.isArray(v)) for (const x of v) f.append(k, x);
    else f.set(k, v);
  }
  return f;
}
const svcRaw = (over: Partial<Record<string, unknown>> = {}) => ({ categoryId: "", name: "کوتاهی مو", slug: "haircut", description: "", icon: "", priceRials: "1500000", durationMin: "45", isActive: true, isBookable: true, isFeatured: false, ...over });
const svcInput = (over: Partial<Record<string, unknown>> = {}) => serviceSchema.parse(svcRaw(over));

describe("money", () => {
  it("parses Rials from Persian/ASCII digits with separators; rejects negatives, decimals and junk", () => {
    expect(parseRials("۱٬۲۵۰٬۰۰۰")).toBe(1250000n);
    expect(parseRials("1,250,000")).toBe(1250000n);
    expect(parseRials("0")).toBe(0n);
    for (const bad of ["-5", "12.5", "1e6", "abc", "", "99999999999999"]) expect(parseRials(bad)).toBeNull();
  });
  it("formats Rial and Toman with Persian digits (integers only, no floats)", () => {
    expect(formatMoney(1250000n, "RIAL")).toBe("۱٬۲۵۰٬۰۰۰ ریال");
    expect(formatMoney("1250000", "TOMAN")).toBe("۱۲۵٬۰۰۰ تومان");
    expect(formatMoney(1255n, "TOMAN")).toBe("۱۲۵٫۵ تومان");
    expect(formatDuration(90)).toBe("۱ ساعت و ۳۰ دقیقه");
    expect(formatDuration(45)).toBe("۴۵ دقیقه");
  });
});

describe("catalog validation", () => {
  it("price ≥ 0 whole Rials; duration 5–600 minutes; slug latin", () => {
    expect(svcInput().priceRials).toBe(1500000n);
    for (const priceRials of ["-1", "10.5", "x"]) expect(serviceSchema.safeParse(svcRaw({ priceRials })).success).toBe(false);
    for (const durationMin of ["4", "601", "30.5", "x"]) expect(serviceSchema.safeParse(svcRaw({ durationMin })).success).toBe(false);
    expect(serviceSchema.safeParse(svcRaw({ durationMin: "۶۰۰" })).success).toBe(true);
    expect(serviceSchema.safeParse(svcRaw({ durationMin: "5" })).success).toBe(true);
    expect(serviceSchema.safeParse(svcRaw({ slug: "کوتاهی" })).success).toBe(false);
  });
  it("service price/duration may be left empty (not set yet); service icon from the allow-list or none", () => {
    expect(svcInput({ priceRials: "", durationMin: "" })).toMatchObject({ priceRials: null, durationMin: null, icon: null });
    expect(svcInput({ icon: "syringe" }).icon).toBe("syringe");
    expect(serviceSchema.safeParse(svcRaw({ icon: "rocket" })).success).toBe(false);
    expect(packageDuration({ durationMin: null, services: [{ service: { durationMin: 30 } }, { service: { durationMin: null } }] })).toBeNull();
    expect(packageDuration({ durationMin: 90, services: [{ service: { durationMin: null } }] })).toBe(90);
    expect(packageDuration({ durationMin: null, services: [{ service: { durationMin: 30 } }, { service: { durationMin: 45 } }] })).toBe(75);
  });
  it("a service without price or duration is shown but cannot be booked", async () => {
    const s = await db.service.create({ data: { name: "بوتاکس مو", slug: "hair-botox", icon: "syringe", priceRials: null, durationMin: null } });
    expect(await getPublicService("hair-botox")).toMatchObject({ priceRials: null, durationMin: null, icon: "syringe" });
    expect(await resolveItem({ serviceId: s.id })).toBeNull();
    await db.service.update({ where: { id: s.id }, data: { priceRials: 5000000n } });
    expect(await resolveItem({ serviceId: s.id })).toBeNull(); // duration still missing
    await db.service.update({ where: { id: s.id }, data: { durationMin: 60 } });
    expect(await resolveItem({ serviceId: s.id })).toMatchObject({ priceRials: 5000000n, durationMin: 60 });
  });
  it("category icon must be from the allow-list; stock empty = unlimited", () => {
    expect(serviceCategorySchema.safeParse({ name: "مو", description: "", icon: "scissors", isActive: true }).success).toBe(true);
    expect(serviceCategorySchema.safeParse({ name: "مو", description: "", icon: "<script>", isActive: true }).success).toBe(false);
    const base = { categoryId: "", name: "شامپو", slug: "shampoo", description: "", priceRials: "500000", isActive: true };
    expect(productSchema.parse({ ...base, stock: "" }).stock).toBeNull();
    expect(productSchema.parse({ ...base, stock: "۱۲" }).stock).toBe(12);
    expect(productSchema.safeParse({ ...base, stock: "-1" }).success).toBe(false);
  });
  it("package needs at least one service; empty duration means sum", () => {
    const base = { name: "پکیج عروس", slug: "bride", description: "", priceRials: "9000000", durationMin: "", isActive: true, isBookable: true };
    expect(packageSchema.safeParse({ ...base, serviceIds: [] }).success).toBe(false);
    expect(packageSchema.parse({ ...base, serviceIds: ["a"] }).durationMin).toBeNull();
    expect(svc.packageDuration({ durationMin: null, services: [{ service: { durationMin: 30 } }, { service: { durationMin: 45 } }] })).toBe(75);
    expect(svc.packageDuration({ durationMin: 60, services: [{ service: { durationMin: 30 } }] })).toBe(60);
  });
});

describe("catalog service rules", () => {
  it("slugs are unique; prices stay BigInt; audit has no BigInt crash", async () => {
    const a = actorOf(await mkUser("SUPER_ADMIN"));
    const s = await svc.createService(svcInput(), a);
    expect(s.priceRials).toBe(1500000n);
    await expect(svc.createService(svcInput({ name: "دیگر" }), a)).rejects.toThrow(svc.CatalogError);
    await svc.updateService(s.id, svcInput({ priceRials: "2000000" }), a);
    expect((await db.service.findUniqueOrThrow({ where: { id: s.id } })).priceRials).toBe(2000000n);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "catalog.updated", targetId: s.id } });
    expect(JSON.stringify(log.meta)).toContain("2000000");
  });

  it("only STYLIST accounts can be assigned to a service", async () => {
    const a = actorOf(await mkUser("SUPER_ADMIN"));
    const stylist = await mkUser("STYLIST");
    const customer = await mkUser("CUSTOMER");
    const s = await svc.createService(svcInput(), a);
    await expect(svc.setServiceStylists(s.id, [customer.id], a)).rejects.toThrow(svc.CatalogError);
    await svc.setServiceStylists(s.id, [stylist.id], a);
    expect(await db.stylistService.count({ where: { serviceId: s.id } })).toBe(1);
    await svc.setServiceStylists(s.id, [], a);
    expect(await db.stylistService.count({ where: { serviceId: s.id } })).toBe(0);
  });

  it("a service used in a package cannot be deleted; package update replaces its services", async () => {
    const a = actorOf(await mkUser("SUPER_ADMIN"));
    const s1 = await svc.createService(svcInput(), a);
    const s2 = await svc.createService(svcInput({ slug: "color", name: "رنگ" }), a);
    const base = { name: "پکیج", slug: "combo", description: "", priceRials: "3000000", durationMin: "", isActive: true, isBookable: true };
    const p = await svc.createPackage(packageSchema.parse({ ...base, serviceIds: [s1.id] }), a);
    await expect(svc.deleteService(s1.id, a)).rejects.toThrow(svc.CatalogError);
    await svc.updatePackage(p.id, packageSchema.parse({ ...base, serviceIds: [s2.id] }), a);
    expect((await db.packageService.findMany({ where: { packageId: p.id } })).map((x) => x.serviceId)).toEqual([s2.id]);
    await svc.deleteService(s1.id, a);
    expect(await db.service.count()).toBe(1);
    await expect(svc.createPackage(packageSchema.parse({ ...base, slug: "x2", serviceIds: ["missing"] }), a)).rejects.toThrow(svc.CatalogError);
  });

  it("images: max 6, removing deletes the upload", async () => {
    const a = actorOf(await mkUser("SUPER_ADMIN"));
    const s = await svc.createService(svcInput(), a);
    const png = async () => new File([new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#123" } }).png().toBuffer())], "a.png", { type: "image/png" });
    for (let i = 0; i < 6; i++) await svc.addCatalogImage({ kind: "service", id: s.id }, { file: await png(), alt: `تصویر ${i}` }, a);
    await expect(svc.addCatalogImage({ kind: "service", id: s.id }, { file: await png(), alt: "زیادی" }, a)).rejects.toThrow(svc.CatalogError);
    const img = await db.catalogImage.findFirstOrThrow();
    await svc.removeCatalogImage(img.id, a);
    expect(await db.catalogImage.count()).toBe(5);
    expect(await db.upload.count()).toBe(5);
  });

  it("public reads hide inactive items and items in inactive categories; prices come as strings", async () => {
    const a = actorOf(await mkUser("SUPER_ADMIN"));
    const cat = await svc.createServiceCategory({ name: "مو", description: null, icon: "scissors", isActive: true }, a);
    const off = await svc.createServiceCategory({ name: "خاموش", description: null, icon: "star", isActive: false }, a);
    await svc.createService(svcInput({ categoryId: cat.id }), a);
    await svc.createService(svcInput({ slug: "hidden-cat", categoryId: off.id }), a);
    await svc.createService(svcInput({ slug: "inactive", isActive: false }), a);
    const c = await getServiceCatalog();
    expect(c.categories.map((x) => x.name)).toEqual(["مو"]);
    expect(c.services.map((x) => x.slug)).toEqual(["haircut"]);
    expect(c.services[0].priceRials).toBe("1500000");
    expect(await getPublicService("inactive")).toBeNull();
    expect(await getPublicService("hidden-cat")).toBeNull();
    expect(await getPublicPackage("nope")).toBeNull();
    const pc = await svc.createProductCategory({ name: "مراقبت", description: null, isActive: true }, a);
    await svc.createProduct(productSchema.parse({ categoryId: pc.id, name: "شامپو", slug: "shampoo", description: "", priceRials: "500000", stock: "", isActive: true }), a);
    await svc.createProduct(productSchema.parse({ categoryId: "", name: "قدیمی", slug: "old", description: "", priceRials: "1", stock: "0", isActive: false }), a);
    expect((await getShopCatalog()).products.map((p) => p.slug)).toEqual(["shampoo"]);
    expect(await getPublicProduct("old")).toBeNull();
  });
});

describe("catalog admin actions authorization", () => {
  const calls: Record<string, () => Promise<unknown>> = {
    createServiceCategoryAction: () => actions.createServiceCategoryAction(undefined, fd({ name: "مو", icon: "scissors", isActive: "on" })),
    updateServiceCategoryAction: () => actions.updateServiceCategoryAction(undefined, fd({ id: "x", name: "مو", icon: "scissors" })),
    deleteServiceCategoryAction: () => actions.deleteServiceCategoryAction(fd({ id: "x" })),
    moveServiceCategoryAction: () => actions.moveServiceCategoryAction(fd({ id: "x", direction: "up" })),
    createServiceAction: () => actions.createServiceAction(undefined, fd({ name: "کوتاهی", slug: "cut", priceRials: "1", durationMin: "30" })),
    updateServiceAction: () => actions.updateServiceAction(undefined, fd({ id: "x", name: "کوتاهی", slug: "cut", priceRials: "1", durationMin: "30" })),
    deleteServiceAction: () => actions.deleteServiceAction(undefined, fd({ id: "x" })),
    moveServiceAction: () => actions.moveServiceAction(fd({ id: "x", direction: "up" })),
    setServiceStylistsAction: () => actions.setServiceStylistsAction(undefined, fd({ id: "x", stylistIds: ["y"] })),
    createPackageAction: () => actions.createPackageAction(undefined, fd({ name: "پکیج", slug: "p", priceRials: "1", serviceIds: ["x"] })),
    updatePackageAction: () => actions.updatePackageAction(undefined, fd({ id: "x", name: "پکیج", slug: "p", priceRials: "1", serviceIds: ["x"] })),
    deletePackageAction: () => actions.deletePackageAction(undefined, fd({ id: "x" })),
    movePackageAction: () => actions.movePackageAction(fd({ id: "x", direction: "up" })),
    createProductCategoryAction: () => actions.createProductCategoryAction(undefined, fd({ name: "مراقبت" })),
    updateProductCategoryAction: () => actions.updateProductCategoryAction(undefined, fd({ id: "x", name: "مراقبت" })),
    deleteProductCategoryAction: () => actions.deleteProductCategoryAction(fd({ id: "x" })),
    moveProductCategoryAction: () => actions.moveProductCategoryAction(fd({ id: "x", direction: "up" })),
    createProductAction: () => actions.createProductAction(undefined, fd({ name: "شامپو", slug: "s", priceRials: "1" })),
    updateProductAction: () => actions.updateProductAction(undefined, fd({ id: "x", name: "شامپو", slug: "s", priceRials: "1" })),
    deleteProductAction: () => actions.deleteProductAction(undefined, fd({ id: "x" })),
    moveProductAction: () => actions.moveProductAction(fd({ id: "x", direction: "up" })),
    addCatalogImageAction: () => actions.addCatalogImageAction(undefined, fd({ ownerKind: "service", ownerId: "x", imageAlt: "تصویر" })),
    removeCatalogImageAction: () => actions.removeCatalogImageAction(fd({ id: "x" })),
  };
  for (const [name, call] of Object.entries(calls)) {
    it(`${name} rejects guests, customers and stylists`, async () => {
      await expect(call()).rejects.toThrow(ForbiddenError);
      sessionToken = (await createSession((await mkUser("CUSTOMER")).id)).token;
      await expect(call()).rejects.toThrow(ForbiddenError);
      sessionToken = (await createSession((await mkUser("STYLIST")).id)).token;
      await expect(call()).rejects.toThrow(ForbiddenError);
      for (const n of [db.serviceCategory.count(), db.service.count(), db.package.count(), db.productCategory.count(), db.product.count()]) expect(await n).toBe(0);
    });
  }

  it("admin creates a service via the action (redirect to editor) and gets field errors for bad input", async () => {
    sessionToken = (await createSession((await mkUser("SUPER_ADMIN")).id)).token;
    const bad = await actions.createServiceAction(undefined, fd({ name: "x", slug: "Bad Slug", priceRials: "-1", durationMin: "1" }));
    expect(Object.keys(bad?.fieldErrors ?? {}).sort()).toEqual(["durationMin", "name", "priceRials", "slug"]);
    await expect(actions.createServiceAction(undefined, fd({ name: "کوتاهی", slug: "cut", priceRials: "۱٬۵۰۰٬۰۰۰", durationMin: "۳۰", isActive: "on", isBookable: "on" }))).rejects.toThrow(/REDIRECT:\/admin\/catalog\/services\//);
    expect((await db.service.findFirstOrThrow()).priceRials).toBe(1500000n);
  });
});
