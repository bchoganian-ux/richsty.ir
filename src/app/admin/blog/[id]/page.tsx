import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getPostForAdmin, listBlogCategories, listBlogTags } from "@/lib/blog/service";
import { mediaUrl } from "@/lib/uploads/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { DeletePostButton, PostForm, PostStatusButton } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "ویرایش مطلب", robots: { index: false } };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/blog/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const [p, cats, tags] = await Promise.all([getPostForAdmin(id), listBlogCategories(), listBlogTags()]);
  if (!p) notFound();
  return (
    <>
      <AdminPageHeader title={p.title} description={p.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}>
        <div className="flex flex-wrap items-center gap-2">
          {p.status === "PUBLISHED" && (
            <Link href={`/blog/${p.slug}`} target="_blank" className="text-sm text-accent-text underline underline-offset-4">
              مشاهده
            </Link>
          )}
          <PostStatusButton id={p.id} status={p.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED"} />
          <DeletePostButton id={p.id} />
        </div>
      </AdminPageHeader>
      <Card>
        <PostForm
          post={{
            id: p.id,
            title: p.title,
            slug: p.slug,
            excerpt: p.excerpt,
            body: p.body,
            categoryId: p.categoryId,
            tagIds: p.tags.map((t) => t.tagId),
            seoTitle: p.seoTitle,
            seoDescription: p.seoDescription,
            image: p.featuredImage ? { url: mediaUrl(p.featuredImage.thumbPath ?? p.featuredImage.path)!, alt: p.featuredImage.alt } : null,
          }}
          categories={cats.map((c) => ({ id: c.id, name: c.name }))}
          tags={tags.map((t) => ({ id: t.id, name: t.name }))}
        />
      </Card>
    </>
  );
}
