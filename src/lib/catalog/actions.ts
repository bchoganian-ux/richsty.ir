"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { UploadError } from "@/lib/uploads/validate";
import { altSchema, fileFromForm } from "@/lib/cms/content-schema";
import {
  packageFromForm,
  packageSchema,
  productCategoryFromForm,
  productCategorySchema,
  productFromForm,
  productSchema,
  serviceCategoryFromForm,
  serviceCategorySchema,
  serviceFromForm,
  serviceSchema,
} from "./schema";
import * as svc from "./service";

// Thin wrappers: role check first -> validate -> service -> refresh pages.

const FIX_ERRORS = "لطفاً خطاهای فرم را برطرف کنید.";
const FAILED = "ذخیره انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);
const dirSchema = z.enum(["up", "down"]);

async function actor() {
  const user = await assertRole(["SUPER_ADMIN"]);
  const { ip } = await getRequestMeta();
  return { id: user.id, ip };
}
function failure(e: unknown, fileField?: string): FormState {
  if (e instanceof UploadError) return { error: FIX_ERRORS, fieldErrors: fileField ? { [fileField]: e.message } : {} };
  if (e instanceof svc.CatalogError) return { error: e.message };
  logger.error("catalog action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
// Admin and public catalog pages are rendered per request; this refreshes the router cache everywhere.
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(CATALOG_TAG); // cached public reads (src/lib/public-cache.ts)
};

type Schema<T> = { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } };

async function save<T>(fd: FormData, read: (fd: FormData) => unknown, schema: Schema<T>, run: (data: T, who: { id: string; ip: string | null }) => Promise<unknown>, msg: string): Promise<FormState> {
  const who = await actor();
  const parsed = schema.safeParse(read(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await run(parsed.data, who);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok(msg);
}

async function withId<T>(fd: FormData, run: (id: string, who: { id: string; ip: string | null }) => Promise<T>, who?: { id: string; ip: string | null }) {
  who ??= await actor();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return null;
  return run(id.data, who);
}

// ---- Service categories ----
export async function createServiceCategoryAction(_p: FormState, fd: FormData) {
  return save(fd, serviceCategoryFromForm, serviceCategorySchema, (d, w) => svc.createServiceCategory(d, w), "دسته اضافه شد.");
}
export async function updateServiceCategoryAction(_p: FormState, fd: FormData) {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  return save(fd, serviceCategoryFromForm, serviceCategorySchema, (d, w) => svc.updateServiceCategory(id.data, d, w), "ذخیره شد.");
}
export async function deleteServiceCategoryAction(fd: FormData): Promise<void> {
  await withId(fd, (id, w) => svc.deleteServiceCategory(id, w));
  refresh();
}
export async function moveServiceCategoryAction(fd: FormData): Promise<void> {
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (dir.success) await withId(fd, (id, w) => svc.moveCatalogRow("serviceCategory", id, dir.data, w));
  refresh();
}

// ---- Services ----
export async function createServiceAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = serviceSchema.safeParse(serviceFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  let id: string;
  try {
    id = (await svc.createService(parsed.data, who)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/admin/catalog/services/${id}`);
}
export async function updateServiceAction(_p: FormState, fd: FormData) {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  return save(fd, serviceFromForm, serviceSchema, (d, w) => svc.updateService(id.data, d, w), "خدمت ذخیره شد.");
}
export async function deleteServiceAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor(); // role check first: a forbidden call throws, never becomes a form error
  try {
    await withId(fd, (id, w) => svc.deleteService(id, w), who);
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect("/admin/catalog/services");
}
export async function moveServiceAction(fd: FormData): Promise<void> {
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (dir.success) await withId(fd, (id, w) => svc.moveCatalogRow("service", id, dir.data, w));
  refresh();
}
export async function setServiceStylistsAction(_p: FormState, fd: FormData): Promise<FormState> {
  const ids = [...new Set(fd.getAll("stylistIds").filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 40))];
  const who = await actor(); // role check first: a forbidden call throws, never becomes a form error
  try {
    await withId(fd, (id, w) => svc.setServiceStylists(id, ids, w), who);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("آرایشگرهای این خدمت ذخیره شد.");
}

// ---- Packages ----
export async function createPackageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = packageSchema.safeParse(packageFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  let id: string;
  try {
    id = (await svc.createPackage(parsed.data, who)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/admin/catalog/packages/${id}`);
}
export async function updatePackageAction(_p: FormState, fd: FormData) {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  return save(fd, packageFromForm, packageSchema, (d, w) => svc.updatePackage(id.data, d, w), "پکیج ذخیره شد.");
}
export async function deletePackageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor(); // role check first: a forbidden call throws, never becomes a form error
  try {
    await withId(fd, (id, w) => svc.deletePackage(id, w), who);
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect("/admin/catalog/packages");
}
export async function movePackageAction(fd: FormData): Promise<void> {
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (dir.success) await withId(fd, (id, w) => svc.moveCatalogRow("package", id, dir.data, w));
  refresh();
}

// ---- Product categories ----
export async function createProductCategoryAction(_p: FormState, fd: FormData) {
  return save(fd, productCategoryFromForm, productCategorySchema, (d, w) => svc.createProductCategory(d, w), "دسته اضافه شد.");
}
export async function updateProductCategoryAction(_p: FormState, fd: FormData) {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  return save(fd, productCategoryFromForm, productCategorySchema, (d, w) => svc.updateProductCategory(id.data, d, w), "ذخیره شد.");
}
export async function deleteProductCategoryAction(fd: FormData): Promise<void> {
  await withId(fd, (id, w) => svc.deleteProductCategory(id, w));
  refresh();
}
export async function moveProductCategoryAction(fd: FormData): Promise<void> {
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (dir.success) await withId(fd, (id, w) => svc.moveCatalogRow("productCategory", id, dir.data, w));
  refresh();
}

// ---- Products ----
export async function createProductAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const parsed = productSchema.safeParse(productFromForm(fd));
  if (!parsed.success) return { error: FIX_ERRORS, fieldErrors: fieldErrors(parsed.error.issues) };
  let id: string;
  try {
    id = (await svc.createProduct(parsed.data, who)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect(`/admin/shop/products/${id}`);
}
export async function updateProductAction(_p: FormState, fd: FormData) {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  return save(fd, productFromForm, productSchema, (d, w) => svc.updateProduct(id.data, d, w), "محصول ذخیره شد.");
}
export async function deleteProductAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor(); // role check first: a forbidden call throws, never becomes a form error
  try {
    await withId(fd, (id, w) => svc.deleteProduct(id, w), who);
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect("/admin/shop/products");
}
export async function moveProductAction(fd: FormData): Promise<void> {
  const dir = dirSchema.safeParse(fd.get("direction"));
  if (dir.success) await withId(fd, (id, w) => svc.moveCatalogRow("product", id, dir.data, w));
  refresh();
}

// ---- Images ----
const ownerSchema = z.object({ kind: z.enum(["service", "package", "product"]), id: idSchema });

export async function addCatalogImageAction(_p: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  const owner = ownerSchema.safeParse({ kind: fd.get("ownerKind"), id: fd.get("ownerId") });
  if (!owner.success) return { error: FAILED };
  const file = fileFromForm(fd, "image");
  const alt = altSchema.safeParse(fd.get("imageAlt") ?? "");
  const errs: Record<string, string> = {};
  if (!file) errs.image = "تصویر را انتخاب کنید.";
  if (!alt.success) errs.imageAlt = alt.error.issues[0].message;
  if (!file || !alt.success) return { error: FIX_ERRORS, fieldErrors: errs };
  try {
    await svc.addCatalogImage(owner.data, { file, alt: alt.data }, who);
  } catch (e) {
    return failure(e, "image");
  }
  refresh();
  return ok("تصویر اضافه شد.");
}
export async function removeCatalogImageAction(fd: FormData): Promise<void> {
  await withId(fd, (id, w) => svc.removeCatalogImage(id, w));
  refresh();
}
