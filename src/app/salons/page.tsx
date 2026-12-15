import type { Metadata } from "next";
import Link from "next/link";
import { Building2, MapPin, Scissors, Search, Sparkles, Users } from "lucide-react";
import { getPublicSalons } from "@/lib/salons/queries";
import { MASHHAD_NEIGHBORHOODS, SALON_GENDER_LABELS } from "@/lib/salons/schema";
import { PageShell } from "@/components/content/page-shell";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import type { SalonGender } from "@/generated/prisma/enums";

export const metadata: Metadata = {
  title: "آرایشگاه‌ها و سالن‌های زیبایی مشهد",
  description: "جستجو و رزرو آنلاین بهترین آرایشگاه‌های زنانه و مردانه مشهد به تفکیک محله و خدمات",
};

export default async function SalonsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string; neighborhood?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const gender: SalonGender | undefined = sp.gender === "MEN" || sp.gender === "WOMEN" ? sp.gender : undefined;
  const neighborhood = sp.neighborhood?.trim() || undefined;
  const q = sp.q?.trim() || undefined;

  const salons = await getPublicSalons({ gender, neighborhood, q });

  const buildUrl = (next: { gender?: string; neighborhood?: string; q?: string }) => {
    const params = new URLSearchParams();
    if (next.gender) params.set("gender", next.gender);
    if (next.neighborhood) params.set("neighborhood", next.neighborhood);
    if (next.q) params.set("q", next.q);
    const s = params.toString();
    return s ? `/salons?${s}` : "/salons";
  };

  return (
    <PageShell
      title="آرایشگاه‌ها و سالن‌های زیبایی مشهد"
      lead="انتخاب از میان بهترین آرایشگاه‌های زنانه و مردانه مشهد با امکان مشاهده آرایشگران، نمونه‌کارها و رزرو آنلاین نوبت"
      wide
    >
      <div className="space-y-8">
        {/* Filter Bar */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Link
                href={buildUrl({ neighborhood, q })}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  !gender ? "bg-accent text-accent-fg" : "border border-border bg-bg text-muted hover:text-text"
                }`}
              >
                همه سالن‌ها
              </Link>
              <Link
                href={buildUrl({ gender: "WOMEN", neighborhood, q })}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  gender === "WOMEN" ? "bg-accent text-accent-fg" : "border border-border bg-bg text-muted hover:text-text"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                آرایشگاه‌های زنانه
              </Link>
              <Link
                href={buildUrl({ gender: "MEN", neighborhood, q })}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  gender === "MEN" ? "bg-accent text-accent-fg" : "border border-border bg-bg text-muted hover:text-text"
                }`}
              >
                <Scissors className="h-4 w-4" />
                آرایشگاه‌های مردانه
              </Link>
            </div>

            <ButtonLink href="/register-salon" size="sm" variant="secondary">
              <Building2 className="h-4 w-4" />
              ثبت سالن شما در مشهد
            </ButtonLink>
          </div>

          <form method="get" action="/salons" className="grid gap-3 sm:grid-cols-3">
            {gender && <input type="hidden" name="gender" value={gender} />}
            <div className="relative sm:col-span-1">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted" />
              <input
                name="q"
                defaultValue={q ?? ""}
                placeholder="جستجوی نام سالن یا خدمت..."
                className="w-full rounded-xl border border-border bg-bg py-2 pe-3 ps-9 text-sm"
              />
            </div>
            <select
              name="neighborhood"
              defaultValue={neighborhood ?? ""}
              className="rounded-xl border border-border bg-bg px-3 py-2 text-sm"
            >
              <option value="">همه محله‌های مشهد</option>
              {MASHHAD_NEIGHBORHOODS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover"
              >
                جستجو و فیلتر
              </button>
              {(gender || neighborhood || q) && (
                <Link
                  href="/salons"
                  className="inline-flex items-center rounded-xl border border-border px-3 py-2 text-xs text-muted hover:text-text"
                >
                  پاک‌کردن
                </Link>
              )}
            </div>
          </form>
        </Card>

        {/* Salons Grid */}
        {salons.length === 0 ? (
          <Card className="py-12 text-center">
            <p className="text-muted">سالنی با این فیلتر پیدا نشد.</p>
            <Link href="/salons" className="mt-3 inline-block text-sm font-medium text-accent-text underline">
              نمایش همه سالن‌های مشهد
            </Link>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {salons.map((salon) => (
              <Link
                key={salon.id}
                href={`/salons/${salon.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:-translate-y-0.5 hover:border-accent"
              >
                <div className="relative h-44 w-full bg-surface-2">
                  {salon.coverUpload ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/media/${salon.coverUpload.thumbPath || salon.coverUpload.path}`}
                      alt={salon.coverUpload.alt || salon.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface-2 to-accent/15">
                      {salon.gender === "WOMEN" ? (
                        <Sparkles className="h-12 w-12 text-accent-text/60" />
                      ) : (
                        <Scissors className="h-12 w-12 text-accent-text/60" />
                      )}
                    </div>
                  )}
                  <span className="absolute start-3 top-3 rounded-full bg-bg/90 px-3 py-1 text-xs font-bold backdrop-blur">
                    {SALON_GENDER_LABELS[salon.gender]}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div>
                    <h2 className="text-lg font-black group-hover:text-accent-text">{salon.name}</h2>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      {salon.city}، {salon.neighborhood || "مشهد"}
                    </p>
                  </div>
                  {salon.description && (
                    <p className="line-clamp-2 text-sm text-muted">{salon.description}</p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {salon._count.members.toLocaleString("fa-IR")} آرایشگر
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Scissors className="h-3.5 w-3.5" />
                      {salon._count.services.toLocaleString("fa-IR")} خدمت
                    </span>
                    <span className="font-bold text-accent-text">مشاهده و رزرو ←</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
