import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { moveRow, nextSortOrder } from "@/lib/ordering";
import { deleteUploadIfUnused, saveImageUpload } from "@/lib/uploads/service";
import { Prisma } from "@/generated/prisma/client";
import { MAX_IMAGES, type PackageInput, type ProductCategoryInput, type ProductInput, type ServiceCategoryInput, type ServiceInput } from "./schema";

// Catalog business rules. Admin callers must have checked the role already.

export class CatalogError extends Error {}

type Actor = { id: string; ip?: string | null };
type Kind = "serviceCategory" | "service" | "package" | "productCategory" | "product";
const TARGET: Record<Kind, string> = { serviceCategory: "ServiceCategory", service: "Service", package: "Package", productCategory: "ProductCategory", product: "Product" };

function isUniqueError(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}
async function withSlug<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueError(e)) throw new CatalogError("این نامک قبلاً استفاده شده است.");
    throw e;
  }
}
const log = (action: "catalog.created" | "catalog.updated" | "catalog.deleted" | "catalog.reordered", kind: Kind, id: string, actor: Actor, meta?: Record<string, unknown>) =>
  audit({ action, actorId: actor.id, targetType: TARGET[kind], targetId: id, ip: actor.ip, meta });

/** BigInt is not JSON: audit metadata gets prices as strings. */
const plain = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v]));

export async function moveCatalogRow(kind: Kind, id: string, direction: "up" | "down", actor: Actor) {
  if (await moveRow(kind, id, direction)) await log("catalog.reordered", kind, id, actor, { direction });
}

// ---- Service categories ----
export async function createServiceCategory(input: ServiceCategoryInput, actor: Actor) {
  const c = await db.serviceCategory.create({ data: { ...input, sortOrder: await nextSortOrder("serviceCategory") } });
  await log("catalog.created", "serviceCategory", c.id, actor, { name: c.name });
  return c;
}
export async function updateServiceCategory(id: string, input: ServiceCategoryInput, actor: Actor) {
  if (!(await db.serviceCategory.findUnique({ where: { id }, select: { id: true } }))) throw new CatalogError("دسته پیدا نشد.");
  await db.serviceCategory.update({ where: { id }, data: input });
  await log("catalog.updated", "serviceCategory", id, actor, input);
}
/** Services in the category stay, without a category. */
export async function deleteServiceCategory(id: string, actor: Actor) {
  const c = await db.serviceCategory.findUnique({ where: { id } });
  if (!c) return;
  await db.serviceCategory.delete({ where: { id } });
  await log("catalog.deleted", "serviceCategory", id, actor, { name: c.name });
}

// ---- Services ----
async function checkCategory(model: "serviceCategory" | "productCategory", id: string | null) {
  if (!id) return;
  const found = model === "serviceCategory" ? await db.serviceCategory.findUnique({ where: { id }, select: { id: true } }) : await db.productCategory.findUnique({ where: { id }, select: { id: true } });
  if (!found) throw new CatalogError("دسته انتخاب‌شده پیدا نشد.");
}

export async function createService(input: ServiceInput, actor: Actor) {
  await checkCategory("serviceCategory", input.categoryId);
  const s = await withSlug(async () => db.service.create({ data: { ...input, sortOrder: await nextSortOrder("service") } }));
  await log("catalog.created", "service", s.id, actor, plain({ name: s.name, priceRials: s.priceRials, durationMin: s.durationMin }));
  return s;
}
export async function updateService(id: string, input: ServiceInput, actor: Actor) {
  const before = await db.service.findUnique({ where: { id } });
  if (!before) throw new CatalogError("خدمت پیدا نشد.");
  await checkCategory("serviceCategory", input.categoryId);
  await withSlug(() => db.service.update({ where: { id }, data: input }));
  await log("catalog.updated", "service", id, actor, plain({ priceRials: { from: before.priceRials.toString(), to: input.priceRials.toString() }, durationMin: { from: before.durationMin, to: input.durationMin }, isActive: input.isActive }));
}
/** Only when nothing depends on it (packages now; bookings in Phase 4B). Otherwise deactivate it. */
export async function deleteService(id: string, actor: Actor) {
  const s = await db.service.findUnique({ where: { id }, include: { _count: { select: { packages: true } }, images: { select: { id: true } } } });
  if (!s) return;
  if (s._count.packages > 0) throw new CatalogError("این خدمت در یک پکیج استفاده شده است؛ به‌جای حذف، آن را غیرفعال کنید.");
  await assertNoBookings("service", id);
  for (const img of s.images) await removeCatalogImage(img.id, actor, { skipAudit: true });
  await db.service.delete({ where: { id } });
  await log("catalog.deleted", "service", id, actor, { name: s.name });
}

/** Replace which stylists offer a service. Only active STYLIST accounts are accepted. */
export async function setServiceStylists(serviceId: string, stylistIds: string[], actor: Actor) {
  if (!(await db.service.findUnique({ where: { id: serviceId }, select: { id: true } }))) throw new CatalogError("خدمت پیدا نشد.");
  const valid = await db.user.findMany({ where: { id: { in: stylistIds }, role: "STYLIST", deletedAt: null }, select: { id: true } });
  if (valid.length !== new Set(stylistIds).size) throw new CatalogError("فقط حساب‌های آرایشگر قابل انتخاب هستند.");
  await db.$transaction([
    db.stylistService.deleteMany({ where: { serviceId } }),
    db.stylistService.createMany({ data: valid.map((u) => ({ serviceId, stylistId: u.id })) }),
  ]);
  await audit({ action: "catalog.stylists_changed", actorId: actor.id, targetType: "Service", targetId: serviceId, ip: actor.ip, meta: { stylists: valid.length } });
}

// ---- Packages ----
async function checkServices(ids: string[]) {
  const n = await db.service.count({ where: { id: { in: ids } } });
  if (n !== ids.length) throw new CatalogError("یکی از خدمات انتخاب‌شده پیدا نشد.");
}
export async function createPackage(input: PackageInput, actor: Actor) {
  const { serviceIds, ...data } = input;
  await checkServices(serviceIds);
  const p = await withSlug(async () =>
    db.package.create({ data: { ...data, sortOrder: await nextSortOrder("package"), services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } }),
  );
  await log("catalog.created", "package", p.id, actor, plain({ name: p.name, priceRials: p.priceRials, services: serviceIds.length }));
  return p;
}
export async function updatePackage(id: string, input: PackageInput, actor: Actor) {
  const { serviceIds, ...data } = input;
  if (!(await db.package.findUnique({ where: { id }, select: { id: true } }))) throw new CatalogError("پکیج پیدا نشد.");
  await checkServices(serviceIds);
  await withSlug(() =>
    db.$transaction([
      db.packageService.deleteMany({ where: { packageId: id } }),
      db.package.update({ where: { id }, data: { ...data, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } }),
    ]),
  );
  await log("catalog.updated", "package", id, actor, plain({ priceRials: data.priceRials, services: serviceIds.length, isActive: data.isActive }));
}
export async function deletePackage(id: string, actor: Actor) {
  const p = await db.package.findUnique({ where: { id }, include: { images: { select: { id: true } } } });
  if (!p) return;
  await assertNoBookings("package", id);
  for (const img of p.images) await removeCatalogImage(img.id, actor, { skipAudit: true });
  await db.package.delete({ where: { id } });
  await log("catalog.deleted", "package", id, actor, { name: p.name });
}

/** Package duration: explicit, or the sum of its services. */
export function packageDuration(p: { durationMin: number | null; services: { service: { durationMin: number } }[] }) {
  return p.durationMin ?? p.services.reduce((sum, s) => sum + s.service.durationMin, 0);
}

// ---- Product categories / products ----
export async function createProductCategory(input: ProductCategoryInput, actor: Actor) {
  const c = await db.productCategory.create({ data: { ...input, sortOrder: await nextSortOrder("productCategory") } });
  await log("catalog.created", "productCategory", c.id, actor, { name: c.name });
  return c;
}
export async function updateProductCategory(id: string, input: ProductCategoryInput, actor: Actor) {
  if (!(await db.productCategory.findUnique({ where: { id }, select: { id: true } }))) throw new CatalogError("دسته پیدا نشد.");
  await db.productCategory.update({ where: { id }, data: input });
  await log("catalog.updated", "productCategory", id, actor, input);
}
export async function deleteProductCategory(id: string, actor: Actor) {
  const c = await db.productCategory.findUnique({ where: { id } });
  if (!c) return;
  await db.productCategory.delete({ where: { id } });
  await log("catalog.deleted", "productCategory", id, actor, { name: c.name });
}
export async function createProduct(input: ProductInput, actor: Actor) {
  await checkCategory("productCategory", input.categoryId);
  const p = await withSlug(async () => db.product.create({ data: { ...input, sortOrder: await nextSortOrder("product") } }));
  await log("catalog.created", "product", p.id, actor, plain({ name: p.name, priceRials: p.priceRials, stock: p.stock }));
  return p;
}
export async function updateProduct(id: string, input: ProductInput, actor: Actor) {
  const before = await db.product.findUnique({ where: { id } });
  if (!before) throw new CatalogError("محصول پیدا نشد.");
  await checkCategory("productCategory", input.categoryId);
  await withSlug(() => db.product.update({ where: { id }, data: input }));
  await log("catalog.updated", "product", id, actor, plain({ priceRials: { from: before.priceRials.toString(), to: input.priceRials.toString() }, stock: { from: before.stock, to: input.stock }, isActive: input.isActive }));
}
export async function deleteProduct(id: string, actor: Actor) {
  const p = await db.product.findUnique({ where: { id }, include: { images: { select: { id: true } } } });
  if (!p) return;
  await assertNoOrders(id);
  for (const img of p.images) await removeCatalogImage(img.id, actor, { skipAudit: true });
  await db.product.delete({ where: { id } });
  await log("catalog.deleted", "product", id, actor, { name: p.name });
}

// ---- Images ----
type Owner = { kind: "service" | "package" | "product"; id: string };
const ownerField = { service: "serviceId", package: "packageId", product: "productId" } as const;

export async function addCatalogImage(owner: Owner, image: { file: File; alt: string }, actor: Actor) {
  const where = { [ownerField[owner.kind]]: owner.id };
  const exists =
    owner.kind === "service"
      ? await db.service.findUnique({ where: { id: owner.id }, select: { id: true } })
      : owner.kind === "package"
        ? await db.package.findUnique({ where: { id: owner.id }, select: { id: true } })
        : await db.product.findUnique({ where: { id: owner.id }, select: { id: true } });
  if (!exists) throw new CatalogError("مورد پیدا نشد.");
  if ((await db.catalogImage.count({ where })) >= MAX_IMAGES) throw new CatalogError(`حداکثر ${MAX_IMAGES} تصویر مجاز است.`);
  const upload = await saveImageUpload(image.file, image.alt, actor);
  const last = await db.catalogImage.aggregate({ where, _max: { sortOrder: true } });
  const img = await db.catalogImage.create({ data: { ...where, uploadId: upload.id, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
  await audit({ action: "catalog.image_added", actorId: actor.id, targetType: TARGET[owner.kind], targetId: owner.id, ip: actor.ip });
  return img;
}

export async function removeCatalogImage(imageId: string, actor: Actor, opts: { skipAudit?: boolean } = {}) {
  const img = await db.catalogImage.findUnique({ where: { id: imageId } });
  if (!img) return;
  await db.catalogImage.delete({ where: { id: imageId } });
  await deleteUploadIfUnused(img.uploadId, actor);
  if (!opts.skipAudit)
    await audit({ action: "catalog.image_removed", actorId: actor.id, targetType: "CatalogImage", targetId: imageId, ip: actor.ip });
}

// Hooks for later blocks (bookings in 4B, orders in 4C) so catalog rows in use are never hard-deleted.
async function assertNoBookings(kind: "service" | "package", id: string) {
  const n = await db.booking.count({ where: kind === "service" ? { serviceId: id } : { packageId: id } });
  if (n > 0) throw new CatalogError("برای این مورد رزرو ثبت شده است؛ به‌جای حذف، آن را غیرفعال کنید.");
}
async function assertNoOrders(productId: string) {
  if ((await db.orderItem.count({ where: { productId } })) > 0) throw new CatalogError("این محصول در سفارش‌ها ثبت شده است؛ به‌جای حذف، آن را غیرفعال کنید.");
}
