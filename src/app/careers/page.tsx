import type { Metadata } from "next";
import { db } from "@/lib/db";
import { pageMetadata } from "@/lib/seo";
import { PageShell } from "@/components/content/page-shell";
import { ApplicationForm } from "@/components/applications/application-forms";
import { Card } from "@/components/ui/card";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "همکاری با ما", description: "درخواست همکاری با سالن به‌عنوان آرایشگر.", path: "/careers" });
}
export const dynamic = "force-dynamic";

export default async function CareersPage() {
  const services = await db.service.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  return (
    <PageShell title="همکاری با ما" lead="اگر آرایشگر حرفه‌ای هستید و دوست دارید به تیم ما بپیوندید، فرم زیر را پر کنید. پس از بررسی با شما تماس می‌گیریم.">
      <Card>
        <ApplicationForm services={services} />
      </Card>
    </PageShell>
  );
}
