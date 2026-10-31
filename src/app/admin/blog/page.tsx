import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { listBlogCategories, listBlogTags, listPostsForAdmin } from "@/lib/blog/service";
import { formatJalaliDateTime } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/row-actions";
import { Card } from "@/components/ui/card";
import { PostForm } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "وبلاگ", robots: { index: false } };

export default async function AdminBlogPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/blog");
  if (forbidden) return <Forbidden />;
  const [posts, cats, tags] = await Promise.all([listPostsForAdmin(), listBlogCategories(), listBlogTags()]);
  return (
    <>
      <AdminPageHeader title="وبلاگ">
        <Link href="/admin/blog/taxonomy" className="text-sm text-accent-text underline underline-offset-4">
          دسته‌ها و برچسب‌ها
        </Link>
      </AdminPageHeader>
      <Card className="p-0">
        <ul className="divide-y divide-border" data-testid="admin-post-list">
          {posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-4" data-testid="admin-post-row">
              <Link href={`/admin/blog/${p.id}`} className="min-w-0 flex-1 font-medium hover:text-accent-text">
                {p.title}
              </Link>
              <span className="text-xs text-muted">
                {p.category?.name && `${p.category.name} · `}
                {formatJalaliDateTime(p.updatedAt)}
              </span>
              <StatusPill on={p.status === "PUBLISHED"} />
            </li>
          ))}
          {posts.length === 0 && <li className="p-4 text-sm text-muted">هنوز مطلبی ننوشته‌اید.</li>}
        </ul>
      </Card>
      <details className="mt-4 rounded-2xl border border-dashed border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-accent-text">مطلب جدید</summary>
        <div className="mt-4">
          <PostForm categories={cats.map((c) => ({ id: c.id, name: c.name }))} tags={tags.map((t) => ({ id: t.id, name: t.name }))} />
        </div>
      </details>
    </>
  );
}
