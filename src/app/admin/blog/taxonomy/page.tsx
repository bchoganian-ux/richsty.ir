import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listBlogCategories, listBlogTags } from "@/lib/blog/service";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { TaxonomyForm } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "دسته‌ها و برچسب‌های وبلاگ", robots: { index: false } };

export default async function TaxonomyPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/blog/taxonomy");
  if (forbidden) return <Forbidden />;
  const [cats, tags] = await Promise.all([listBlogCategories(), listBlogTags()]);
  return (
    <>
      <AdminPageHeader title="دسته‌ها و برچسب‌های وبلاگ" />
      <div className="space-y-6">
        <Card className="space-y-3">
          <h2 className="font-bold">دسته‌ها</h2>
          {cats.map((c) => (
            <TaxonomyForm key={c.id} kind="category" row={c} />
          ))}
          <TaxonomyForm kind="category" />
        </Card>
        <Card className="space-y-3">
          <h2 className="font-bold">برچسب‌ها</h2>
          {tags.map((t) => (
            <TaxonomyForm key={t.id} kind="tag" row={t} />
          ))}
          <TaxonomyForm kind="tag" />
        </Card>
      </div>
    </>
  );
}
