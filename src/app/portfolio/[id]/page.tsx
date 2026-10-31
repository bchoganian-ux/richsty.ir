import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicPortfolioItem } from "@/lib/portfolio/queries";
import { pageMetadata } from "@/lib/seo";
import { formatJalaliDateTime } from "@/lib/format";
import { PageShell } from "@/components/content/page-shell";
import { BeforeAfter } from "@/components/portfolio/before-after";

const valid = (id: string) => /^[a-z0-9]{10,40}$/.test(id);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const it = valid(id) ? await getPublicPortfolioItem(id) : null;
  if (!it) return {};
  return pageMetadata({ title: `نمونه‌کار ${it.serviceName}`, description: it.description, path: `/portfolio/${it.id}` });
}

export default async function PortfolioItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const it = valid(id) ? await getPublicPortfolioItem(id) : null;
  if (!it) notFound();
  return (
    <PageShell title={it.serviceName} lead={[it.category?.name, it.stylistName && `آرایشگر: ${it.stylistName}`, formatJalaliDateTime(it.completedAt).split("،")[0]].filter(Boolean).join(" · ")}>
      <div className="space-y-6">
        <BeforeAfter before={it.before} after={it.after} />
        {it.description && <p className="whitespace-pre-line leading-8">{it.description}</p>}
        <Link href="/portfolio" className="text-sm text-accent-text underline underline-offset-4">
          همه نمونه‌کارها
        </Link>
      </div>
    </PageShell>
  );
}
