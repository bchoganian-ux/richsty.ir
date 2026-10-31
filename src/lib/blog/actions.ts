"use server";

import { revalidatePath, updateTag } from "next/cache";
import { BLOG_TAG } from "@/lib/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertRole } from "@/lib/auth/guard";
import { getRequestMeta } from "@/lib/auth/current-user";
import { fieldErrors, type FormState } from "@/lib/form";
import { logger } from "@/lib/logger";
import { UploadError } from "@/lib/uploads/validate";
import { altSchema, fileFromForm } from "@/lib/cms/content-schema";
import * as svc from "./service";

const FAILED = "انجام نشد. دوباره تلاش کنید.";
const idSchema = z.string().min(1).max(40);

async function admin() {
  const u = await assertRole(["SUPER_ADMIN"]);
  const { ip } = await getRequestMeta();
  return { id: u.id, role: u.role, ip };
}
function failure(e: unknown): FormState {
  if (e instanceof UploadError) return { error: "تصویر قابل قبول نیست.", fieldErrors: { image: e.message } };
  if (e instanceof svc.BlogError) return { error: e.message };
  logger.error("blog action failed", { error: e });
  return { error: FAILED };
}
const ok = (msg: string): FormState => ({ success: msg, at: Date.now() });
const refresh = () => {
  revalidatePath("/", "layout");
  updateTag(BLOG_TAG); // cached public reads (src/lib/public-cache.ts)
};

export async function savePostAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = fd.get("id") ? idSchema.safeParse(fd.get("id")) : null;
  if (id && !id.success) return { error: FAILED };
  const parsed = svc.postSchema.safeParse({
    title: fd.get("title") ?? "",
    slug: fd.get("slug") ?? "",
    excerpt: fd.get("excerpt") ?? "",
    body: String(fd.get("body") ?? "").replace(/\r\n/g, "\n"),
    categoryId: fd.get("categoryId") ?? "",
    tagIds: fd.getAll("tagIds").filter((v): v is string => typeof v === "string" && v.length > 0),
    seoTitle: fd.get("seoTitle") ?? "",
    seoDescription: fd.get("seoDescription") ?? "",
  });
  const file = fileFromForm(fd, "image");
  const alt = file ? altSchema.safeParse(fd.get("imageAlt") ?? "") : null;
  const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error.issues);
  if (alt && !alt.success) errs.imageAlt = alt.error.issues[0].message;
  if (!parsed.success || Object.keys(errs).length) return { error: "لطفاً خطاهای فرم را برطرف کنید.", fieldErrors: errs };
  let postId: string;
  try {
    postId = (await svc.savePost(id?.success ? id.data : null, parsed.data, file && alt?.success ? { file, alt: alt.data } : null, me)).id;
  } catch (e) {
    return failure(e);
  }
  refresh();
  if (!id) redirect(`/admin/blog/${postId}`);
  return ok("مطلب ذخیره شد.");
}

export async function postStatusAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const parsed = z.object({ id: idSchema, status: z.enum(["DRAFT", "PUBLISHED"]) }).safeParse({ id: fd.get("id"), status: fd.get("status") });
  if (!parsed.success) return { error: FAILED };
  try {
    await svc.setPostStatus(parsed.data.id, parsed.data.status, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok(parsed.data.status === "PUBLISHED" ? "منتشر شد." : "از انتشار خارج شد.");
}

export async function deletePostAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return { error: FAILED };
  try {
    await svc.deletePost(id.data, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  redirect("/admin/blog");
}

export async function saveTaxonomyAction(_p: FormState, fd: FormData): Promise<FormState> {
  const me = await admin();
  const kind = fd.get("kind") === "tag" ? "tag" : "category";
  try {
    await svc.saveTaxonomy(kind, { id: (fd.get("id") as string) || null, name: String(fd.get("name") ?? ""), slug: String(fd.get("slug") ?? "") }, me);
  } catch (e) {
    return failure(e);
  }
  refresh();
  return ok("ذخیره شد.");
}
