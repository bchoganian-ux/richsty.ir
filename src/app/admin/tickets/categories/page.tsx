import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { listTicketCategories } from "@/lib/support/queries";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { TicketCategoryForm } from "@/components/support/ticket-forms";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "دسته‌های تیکت", robots: { index: false } };

export default async function TicketCategoriesPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/tickets/categories");
  if (forbidden) return <Forbidden />;
  const cats = await listTicketCategories();
  return (
    <>
      <AdminPageHeader title="دسته‌های تیکت" description="دسته‌های فعال در فرم تیکت جدید به مشتری نمایش داده می‌شوند. دسته‌ها حذف نمی‌شوند؛ غیرفعال کنید." />
      <Card className="space-y-4">
        {cats.map((c) => (
          <TicketCategoryForm key={c.id} category={c} />
        ))}
        <div className="border-t border-border pt-4">
          <TicketCategoryForm />
        </div>
      </Card>
    </>
  );
}
