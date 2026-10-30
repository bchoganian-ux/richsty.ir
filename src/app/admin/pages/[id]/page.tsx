import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/auth/guard";
import { getPageForAdmin } from "@/lib/cms/content-queries";
import { deletePageAction } from "@/lib/cms/content-actions";
import { PAGE_KIND_LABELS } from "@/lib/cms/content-schema";
import { publicPagePath } from "@/lib/cms/paths";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmDeleteButton } from "@/components/admin/row-actions";
import { PageForm } from "./page-form";

export const metadata: Metadata = { title: "ویرایش صفحه", robots: { index: false } };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], `/admin/pages/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const page = await getPageForAdmin(id);
  if (!page) notFound();
  const system = page.kind === "ABOUT" || page.kind === "CONTACT";
  const path = publicPagePath(page);
  return (
    <>
      <AdminPageHeader title={`ویرایش: ${page.title}`} description={`${PAGE_KIND_LABELS[page.kind]} · آدرس عمومی: ${path}`}>
        <div className="flex items-center gap-2">
          {page.isPublished && (
            <Link href={path} className="text-sm text-accent-text underline underline-offset-4" target="_blank">
              مشاهده صفحه
            </Link>
          )}
          {!system && <ConfirmDeleteButton id={page.id} label={page.title} action={deletePageAction} />}
        </div>
      </AdminPageHeader>
      <PageForm
        page={{
          id: page.id,
          title: page.title,
          slug: page.slug,
          kind: page.kind,
          body: page.body,
          isPublished: page.isPublished,
          seoTitle: page.seoTitle ?? "",
          seoDescription: page.seoDescription ?? "",
        }}
        system={system}
      />
    </>
  );
}
