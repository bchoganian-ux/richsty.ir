import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listServiceCategoriesForAdmin, listStylistOptions } from "@/lib/catalog/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { ManualEntryForm } from "@/components/portfolio/admin-forms";

export const metadata: Metadata = { title: "نمونه‌کار دستی", robots: { index: false } };

export default async function NewPortfolioPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/portfolio/new");
  if (forbidden) return <Forbidden />;
  const [cats, stylists] = await Promise.all([listServiceCategoriesForAdmin(), listStylistOptions()]);
  return (
    <>
      <AdminPageHeader title="نمونه‌کار دستی" description="عکس‌ها خصوصی ذخیره می‌شوند و فقط پس از انتشار، نسخه عمومی جداگانه ساخته می‌شود." />
      <Card className="max-w-3xl">
        <ManualEntryForm categories={cats.map((c) => ({ id: c.id, name: c.name }))} stylists={stylists.map((s) => ({ id: s.id, name: s.name }))} />
      </Card>
    </>
  );
}
