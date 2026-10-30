import Link from "next/link";
import { toPersianDigits } from "@/lib/format";

/** Prev/next links that keep the current filters. */
export function Pagination({ page, pages, base, params }: { page: number; pages: number; base: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("page", String(p));
    return `${base}?${sp.toString()}`;
  };
  const link = "rounded-xl border border-border px-3 py-1.5 text-sm hover:bg-surface-2";
  return (
    <nav aria-label="صفحه‌بندی" className="mt-4 flex items-center justify-center gap-3" data-testid="pagination">
      {page > 1 && (
        <Link href={href(page - 1)} className={link} rel="prev">
          قبلی
        </Link>
      )}
      <span className="text-sm text-muted">
        صفحه {toPersianDigits(String(page))} از {toPersianDigits(String(pages))}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} className={link} rel="next">
          بعدی
        </Link>
      )}
    </nav>
  );
}
