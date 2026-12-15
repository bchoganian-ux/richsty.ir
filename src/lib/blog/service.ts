import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteUploadIfUnused, mediaUrl, saveImageUpload } from "@/lib/uploads/service";
import { catalogSlugSchema } from "@/lib/catalog/schema";
import { Prisma } from "@/generated/prisma/client";

export class BlogError extends Error {}
type Actor = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER"; ip?: string | null };
const adminOnly = (a: Actor) => {
  if (a.role !== "SUPER_ADMIN") throw new BlogError("فقط مدیر.");
};

export const blogSlugSchema = catalogSlugSchema;
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "متن طولانی است.")
    .transform((v) => v || null);

export const postSchema = z.object({
  title: z.string().trim().min(3, "عنوان را وارد کنید.").max(150, "عنوان طولانی است."),
  slug: blogSlugSchema,
  excerpt: optional(300),
  body: z.string().max(50_000, "متن طولانی است."),
  categoryId: z
    .string()
    .max(40)
    .transform((v) => v || null),
  tagIds: z.array(z.string().min(1).max(40)).max(20),
  seoTitle: optional(70),
  seoDescription: optional(170),
});
export type PostInput = z.infer<typeof postSchema>;

const unique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export async function savePost(id: string | null, input: PostInput, image: { file: File; alt: string } | null, actor: Actor) {
  adminOnly(actor);
  if (input.categoryId && !(await db.blogCategory.findUnique({ where: { id: input.categoryId }, select: { id: true } }))) throw new BlogError("دسته نامعتبر است.");
  if ((await db.blogTag.count({ where: { id: { in: input.tagIds } } })) !== new Set(input.tagIds).size) throw new BlogError("برچسب نامعتبر است.");
  const before = id ? await db.blogPost.findUnique({ where: { id } }) : null;
  if (id && !before) throw new BlogError("مطلب پیدا نشد.");
  const upload = image ? await saveImageUpload(image.file, image.alt, actor) : null;
  const { tagIds, ...data } = input;
  try {
    const post = id
      ? await db.blogPost.update({
          where: { id },
          data: { ...data, ...(upload ? { featuredImageId: upload.id } : {}), tags: { deleteMany: {}, create: [...new Set(tagIds)].map((tagId) => ({ tagId })) } },
        })
      : await db.blogPost.create({ data: { ...data, authorId: actor.id, featuredImageId: upload?.id ?? null, tags: { create: [...new Set(tagIds)].map((tagId) => ({ tagId })) } } });
    if (upload && before?.featuredImageId) await deleteUploadIfUnused(before.featuredImageId, actor);
    await audit({ action: "blog.saved", actorId: actor.id, targetType: "BlogPost", targetId: post.id, ip: actor.ip, meta: { slug: post.slug } });
    return post;
  } catch (e) {
    if (upload) await deleteUploadIfUnused(upload.id, actor);
    if (unique(e)) throw new BlogError("این نامک قبلاً استفاده شده است.");
    throw e;
  }
}

export async function setPostStatus(id: string, status: "DRAFT" | "PUBLISHED", actor: Actor) {
  adminOnly(actor);
  const p = await db.blogPost.findUnique({ where: { id } });
  if (!p) throw new BlogError("مطلب پیدا نشد.");
  if (status === "PUBLISHED" && p.body.trim().length < 20) throw new BlogError("متن مطلب برای انتشار خیلی کوتاه است.");
  if (p.status === status) return;
  await db.blogPost.update({ where: { id }, data: { status, publishedAt: status === "PUBLISHED" ? (p.publishedAt ?? new Date()) : p.publishedAt } });
  await audit({ action: status === "PUBLISHED" ? "blog.published" : "blog.unpublished", actorId: actor.id, targetType: "BlogPost", targetId: id, ip: actor.ip });
}

export async function deletePost(id: string, actor: Actor) {
  adminOnly(actor);
  const p = await db.blogPost.findUnique({ where: { id } });
  if (!p) return;
  await db.blogPost.delete({ where: { id } });
  await deleteUploadIfUnused(p.featuredImageId, actor);
  await audit({ action: "blog.deleted", actorId: actor.id, targetType: "BlogPost", targetId: id, ip: actor.ip, meta: { slug: p.slug } });
}

export async function saveTaxonomy(kind: "category" | "tag", input: { id?: string | null; name: string; slug: string }, actor: Actor) {
  adminOnly(actor);
  const slug = blogSlugSchema.safeParse(input.slug);
  if (!slug.success) throw new BlogError(slug.error.issues[0].message);
  const name = input.name.trim();
  if (name.length < 2 || name.length > 100) throw new BlogError("نام را وارد کنید.");
  try {
    const row =
      kind === "category"
        ? input.id
          ? await db.blogCategory.update({ where: { id: input.id }, data: { name, slug: slug.data } })
          : await db.blogCategory.create({ data: { name, slug: slug.data, sortOrder: await db.blogCategory.count() } })
        : input.id
          ? await db.blogTag.update({ where: { id: input.id }, data: { name: name.slice(0, 60), slug: slug.data } })
          : await db.blogTag.create({ data: { name: name.slice(0, 60), slug: slug.data } });
    await audit({ action: "blog.taxonomy_saved", actorId: actor.id, targetType: kind === "category" ? "BlogCategory" : "BlogTag", targetId: row.id, ip: actor.ip });
    return row;
  } catch (e) {
    if (unique(e)) throw new BlogError("این نامک قبلاً استفاده شده است.");
    throw e;
  }
}

// ---- Public reads (published only) ----

const PUBLIC = { status: "PUBLISHED" as const };
export const BLOG_PAGE_SIZE = 10;

const cardSelect = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  publishedAt: true,
  category: { select: { name: true, slug: true } },
  featuredImage: { select: { thumbPath: true, path: true, alt: true, visibility: true } },
} as const;

type Card = { id: string; title: string; slug: string; excerpt: string | null; publishedAt: Date | null; category: { name: string; slug: string } | null; featuredImage: { thumbPath: string | null; path: string; alt: string; visibility: string } | null };
const toCard = (p: Card) => ({ ...p, image: p.featuredImage?.visibility === "PUBLIC" ? { url: mediaUrl(p.featuredImage.thumbPath ?? p.featuredImage.path)!, alt: p.featuredImage.alt } : null });

export async function listPublicPosts(q: { category?: string; tag?: string; search?: string; page: number; take?: number }) {
  const take = q.take ?? BLOG_PAGE_SIZE;
  const where: Prisma.BlogPostWhereInput = { ...PUBLIC };
  if (q.category) where.category = { slug: q.category };
  if (q.tag) where.tags = { some: { tag: { slug: q.tag } } };
  if (q.search) where.title = { contains: q.search };
  const [total, rows] = await Promise.all([
    db.blogPost.count({ where }),
    db.blogPost.findMany({ where, orderBy: { publishedAt: "desc" }, skip: (q.page - 1) * take, take, select: cardSelect }),
  ]);
  return { total, posts: rows.map(toCard), pages: Math.max(1, Math.ceil(total / take)) };
}
export type PublicPostCard = ReturnType<typeof toCard>;

export async function getPublicPost(slug: string) {
  const p = await db.blogPost.findFirst({
    where: { slug, ...PUBLIC },
    select: {
      ...cardSelect,
      body: true,
      seoTitle: true,
      seoDescription: true,
      updatedAt: true,
      author: { select: { name: true } },
      featuredImage: { select: { path: true, thumbPath: true, alt: true, width: true, height: true, visibility: true } },
      tags: { select: { tag: { select: { name: true, slug: true } } } },
    },
  });
  if (!p) return null;
  const img = p.featuredImage?.visibility === "PUBLIC" ? { url: mediaUrl(p.featuredImage.path)!, thumbUrl: mediaUrl(p.featuredImage.thumbPath ?? p.featuredImage.path)!, alt: p.featuredImage.alt, width: p.featuredImage.width, height: p.featuredImage.height } : null;
  return { ...p, image: img, tags: p.tags.map((t) => t.tag) };
}

export const listBlogCategories = () => db.blogCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
export const listBlogTags = () => db.blogTag.findMany({ orderBy: { name: "asc" } });
export const listPostsForAdmin = () =>
  db.blogPost.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }], take: 200, select: { id: true, title: true, slug: true, status: true, publishedAt: true, updatedAt: true, category: { select: { name: true } } } });
export const getPostForAdmin = (id: string) =>
  db.blogPost.findUnique({ where: { id }, include: { tags: { select: { tagId: true } }, featuredImage: { select: { thumbPath: true, path: true, alt: true } } } });
export const listPublishedPostsForSitemap = () => db.blogPost.findMany({ where: PUBLIC, select: { slug: true, updatedAt: true } });
