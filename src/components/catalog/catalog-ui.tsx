import Link from "next/link";
import { Clock, ImageIcon } from "lucide-react";
import { CategoryIcon } from "@/lib/catalog/icons";
import type { PublicImage } from "@/lib/catalog/queries";
import { formatDuration, formatMoney, type PriceUnitName } from "@/lib/money";
import { ResponsiveImg } from "@/components/ui/responsive-img";
import { Card } from "@/components/ui/card";

export function Price({ rials, unit, className }: { rials: string | null; unit: PriceUnitName; className?: string }) {
  return (
    <span className={className} data-testid="price">
      {rials == null ? "قیمت: تعیین نشده" : formatMoney(rials, unit)}
    </span>
  );
}

export function Duration({ min }: { min: number | null }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted">
      <Clock className="h-4 w-4" aria-hidden />
      {min == null ? "مدت: تعیین نشده" : formatDuration(min)}
    </span>
  );
}

/** Card linking to a service, package or product. */
export function CatalogCard({ href, title, image, icon, children, headingLevel = "h3", testId = "catalog-card" }: { href: string; title: string; image?: PublicImage; icon?: string | null; children?: React.ReactNode; headingLevel?: "h2" | "h3"; testId?: string }) {
  const H = headingLevel;
  return (
    <Link href={href} className="group block" data-testid={testId}>
      <Card className="flex h-full flex-col gap-3 p-4 transition-colors group-hover:border-accent">
        <div className="aspect-[4/3] overflow-hidden rounded-xl bg-surface-2">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- our own resized WebP
            <img src={image.thumbUrl} alt={image.alt} width={400} height={300} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-muted">
              {icon ? <CategoryIcon name={icon} className="h-10 w-10 text-accent-text" /> : <ImageIcon className="h-8 w-8" aria-hidden />}
            </div>
          )}
        </div>
        <H className="flex items-center gap-2 font-bold" data-testid="card-title">
          {icon && (
            <span data-testid="service-icon" data-icon={icon}>
              <CategoryIcon name={icon} className="h-4 w-4 shrink-0 text-accent-text" />
            </span>
          )}
          {title}
        </H>
        {children}
      </Card>
    </Link>
  );
}

export function Gallery({ images }: { images: PublicImage[] }) {
  if (images.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="gallery">
      {images.map((img, i) => (
        <ResponsiveImg
          key={img.id}
          src={img.url}
          thumb={img.thumbUrl}
          alt={img.alt}
          width={img.width}
          height={img.height}
          priority={i === 0}
          sizes={i === 0 ? "(min-width: 768px) 768px, 100vw" : "(min-width: 640px) 384px, 100vw"}
          className={i === 0 ? "w-full rounded-2xl object-cover sm:col-span-2" : "w-full rounded-2xl object-cover"}
        />
      ))}
    </div>
  );
}

export function EmptyCatalog({ text }: { text: string }) {
  return (
    <Card className="text-center text-muted" data-testid="catalog-empty">
      {text}
    </Card>
  );
}
