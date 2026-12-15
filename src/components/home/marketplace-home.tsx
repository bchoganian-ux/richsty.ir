import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  CalendarCheck,
  CheckCircle2,
  MapPin,
  Scissors,
  Sparkles,
  Users,
} from "lucide-react";
import type { PublicServiceCatalog } from "@/lib/catalog/queries";
import type { PriceUnitName } from "@/lib/money";
import { formatMoney } from "@/lib/money";
import { CatalogCard, Duration, Price } from "@/components/catalog/catalog-ui";
import type { PublicPortfolioItem } from "@/lib/portfolio/queries";
import type { PublicPostCard } from "@/lib/blog/service";
import type { PublicTeamMember } from "@/lib/cms/content-queries";
import type { SiteSettings } from "@/lib/cms/schema";
import { PortfolioCarousel } from "@/components/portfolio/carousel";
import { PostCard } from "@/components/blog/post-card";
import { TeamCard } from "@/components/content/team-card";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PLAN_INTERVAL_LABELS, SALON_GENDER_LABELS } from "@/lib/salons/schema";

type SalonCard = {
  id: string;
  name: string;
  slug: string;
  gender: "MEN" | "WOMEN";
  city: string;
  neighborhood: string | null;
  description: string | null;
  coverUpload: { path: string; thumbPath: string | null; alt: string } | null;
  _count: { members: number; services: number; portfolio: number };
};

type PlanCard = {
  id: string;
  name: string;
  interval: "WEEKLY" | "MONTHLY" | "YEARLY";
  durationDays: number;
  priceRials: bigint;
  maxStylists: number | null;
  description: string | null;
  features: unknown;
  isFeatured: boolean;
};

export function MarketplaceHome({
  settings,
  salons,
  stats,
  catalog,
  unit,
  team,
  portfolio,
  posts,
  plans,
  enableSubscriptions,
}: {
  settings: SiteSettings;
  salons: SalonCard[];
  stats: { salons: number; menSalons: number; womenSalons: number; stylists: number; services: number; bookings: number };
  catalog: PublicServiceCatalog;
  unit: PriceUnitName;
  team: PublicTeamMember[];
  portfolio: PublicPortfolioItem[];
  posts: PublicPostCard[];
  plans: PlanCard[];
  enableSubscriptions: boolean;
}) {
  const featuredServices = catalog.services.slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl space-y-20 px-4 pb-12" data-testid="home-sections">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-bl from-accent/15 via-surface to-surface p-8 pt-12 shadow-card md:p-14" data-testid="home-section-HERO">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-xs font-bold text-accent-text">
            <MapPin className="h-3.5 w-3.5" />
            پلتفرم جامع آرایشگاه‌های زنانه و مردانه مشهد
          </span>

          <h1 className="text-3xl font-black leading-tight md:text-5xl">
            رزرو آنلاین بهترین <span className="text-accent-text">آرایشگاه‌ها و سالن‌های زیبایی</span> مشهد
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-muted md:text-lg">
            {settings.tagline || "انتخاب آرایشگاه زنانه یا مردانه در محله دلخواه شما در مشهد، مشاهده نمونه‌کارهای واقعی قبل و بعد، انتخاب آرایشگر و رزرو آنلاین نوبت در چند ثانیه."}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink href="/salons?gender=WOMEN" size="lg">
              <Sparkles className="h-5 w-5" />
              آرایشگاه‌های زنانه مشهد
            </ButtonLink>
            <ButtonLink href="/salons?gender=MEN" size="lg" variant="secondary">
              <Scissors className="h-5 w-5" />
              آرایشگاه‌های مردانه مشهد
            </ButtonLink>
            <ButtonLink href="/register-salon" size="lg" variant="ghost">
              <Building2 className="h-5 w-5" />
              ثبت سالن شما
            </ButtonLink>
          </div>
        </div>

        {/* Live Stats Strip */}
        <div className="mt-10 grid grid-cols-2 gap-3 border-t border-border/80 pt-6 sm:grid-cols-4">
          <div className="rounded-2xl bg-bg/70 p-3.5 backdrop-blur">
            <p className="text-2xl font-black text-accent-text">{stats.salons.toLocaleString("fa-IR")}+</p>
            <p className="text-xs text-muted">سالن فعال در مشهد</p>
          </div>
          <div className="rounded-2xl bg-bg/70 p-3.5 backdrop-blur">
            <p className="text-2xl font-black text-accent-text">{stats.stylists.toLocaleString("fa-IR")}+</p>
            <p className="text-xs text-muted">آرایشگر و متخصص لاین</p>
          </div>
          <div className="rounded-2xl bg-bg/70 p-3.5 backdrop-blur">
            <p className="text-2xl font-black text-accent-text">{stats.services.toLocaleString("fa-IR")}+</p>
            <p className="text-xs text-muted">خدمت زیبایی و پیرایش</p>
          </div>
          <div className="rounded-2xl bg-bg/70 p-3.5 backdrop-blur">
            <p className="text-2xl font-black text-accent-text">۲۴/۷</p>
            <p className="text-xs text-muted">نوبت‌دهی آنلاین سریع</p>
          </div>
        </div>
      </section>

      {/* 2. FEATURED SALONS IN MASHHAD */}
      {salons.length > 0 && (
        <section className="space-y-6" aria-labelledby="home-salons-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="home-salons-heading" className="text-2xl font-black md:text-3xl">
                سالن‌ها و آرایشگاه‌های برگزیده مشهد
              </h2>
              <p className="mt-1 text-sm text-muted">
                آرایشگاه‌های زنانه و مردانه معتبر با پنل اختصاصی، آرایشگران متخصص و نوبت‌دهی آنلاین
              </p>
            </div>
            <Link href="/salons" className="inline-flex items-center gap-1 text-sm font-bold text-accent-text hover:underline">
              مشاهده همه سالن‌ها
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {salons.map((salon) => (
              <Link
                key={salon.id}
                href={`/salons/${salon.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:-translate-y-0.5 hover:border-accent"
              >
                <div className="relative h-40 w-full bg-surface-2">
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
                        <Sparkles className="h-10 w-10 text-accent-text/60" />
                      ) : (
                        <Scissors className="h-10 w-10 text-accent-text/60" />
                      )}
                    </div>
                  )}
                  <span className="absolute start-2.5 top-2.5 rounded-full bg-bg/90 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur">
                    {SALON_GENDER_LABELS[salon.gender]}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h3 className="font-black group-hover:text-accent-text">{salon.name}</h3>
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                    {salon.neighborhood || salon.city}
                  </p>
                  {salon.description && <p className="line-clamp-2 text-xs text-muted">{salon.description}</p>}
                  <div className="mt-auto flex items-center justify-between border-t border-border pt-2.5 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {salon._count.members.toLocaleString("fa-IR")} آرایشگر
                    </span>
                    <span className="font-bold text-accent-text">ورود به سالن ←</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. POPULAR SERVICES */}
      {featuredServices.length > 0 && (
        <section className="space-y-6" aria-labelledby="home-services-heading" data-testid="home-section-SERVICES">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="home-services-heading" className="text-2xl font-black md:text-3xl">
                خدمات محبوب زیبایی و پیرایش
              </h2>
              <p className="mt-1 text-sm text-muted">از کوتاهی و گریم داماد تا لاین ناخن، رنگ و لایت، کراتین و فیشیال تخصصی</p>
            </div>
            <Link href="/services" className="inline-flex items-center gap-1 text-sm font-bold text-accent-text hover:underline">
              همه خدمات
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredServices.map((f) => (
              <CatalogCard key={f.id} href={`/services/${f.slug}`} title={f.name} image={f.images[0]} icon={f.icon}>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                  <Price rials={f.priceRials} unit={unit} className="font-bold text-accent-text" />
                  <Duration min={f.durationMin} />
                </div>
              </CatalogCard>
            ))}
          </div>
        </section>
      )}

      {/* 4. BEFORE / AFTER PORTFOLIO */}
      {portfolio.length > 0 && (
        <section className="space-y-6" aria-labelledby="home-portfolio-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="home-portfolio-heading" className="text-2xl font-black md:text-3xl">
                نمونه‌کارهای واقعی قبل و بعد
              </h2>
              <p className="mt-1 text-sm text-muted">نمونه‌کارهای منتشرشده با رضایت مشتری از سالن‌های برتر مشهد</p>
            </div>
            <Link href="/portfolio" className="inline-flex items-center gap-1 text-sm font-bold text-accent-text hover:underline">
              همه نمونه‌کارها
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
          <PortfolioCarousel
            label="نمونه‌کارهای واقعی قبل و بعد"
            slides={portfolio.map((p) => ({
              id: p.id,
              title: p.serviceName,
              subtitle: p.category?.name ?? null,
              image: { url: p.after.url, thumbUrl: p.after.thumbUrl, alt: p.after.alt, width: p.after.width, height: p.after.height },
            }))}
          />
        </section>
      )}

      {/* 5. TOP STYLISTS */}
      {team.length > 0 && (
        <section className="space-y-6" aria-labelledby="home-team-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="home-team-heading" className="text-2xl font-black md:text-3xl">
                آرایشگران و متخصصین برتر مشهد
              </h2>
              <p className="mt-1 text-sm text-muted">هر متخصص در لاین اختصاصی خود آماده ارائه خدمات حرفه‌ای است</p>
            </div>
            <Link href="/team" className="inline-flex items-center gap-1 text-sm font-bold text-accent-text hover:underline">
              مشاهده همه آرایشگران
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {team.slice(0, 6).map((m) => (
              <TeamCard key={m.id} member={m} />
            ))}
          </div>
        </section>
      )}

      {/* 6. SALON OWNERS CTA & PLANS */}
      <section className="rounded-3xl border border-border bg-surface p-8 shadow-card md:p-10" aria-labelledby="home-owners-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent-text">
              ویژه مدیران سالن‌ها و آرایشگاه‌های مشهد
            </span>
            <h2 id="home-owners-heading" className="text-2xl font-black md:text-3xl">
              صاحب آرایشگاه یا سالن زیبایی هستید؟ همین حالا عضو شوید
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              پنل اختصاصی سالن خود را بسازید، آرایشگران و لاین‌های اجاره‌ای زیرمجموعه را تعریف کنید، درصد سهم سالن را برای هر نفر مشخص کنید و نوبت‌دهی آنلاین را ۲۴ ساعته فعال نمایید.
            </p>
          </div>
          <ButtonLink href="/register-salon" size="lg">
            <CalendarCheck className="h-5 w-5" />
            ثبت آرایشگاه شما در مشهد
          </ButtonLink>
        </div>

        {enableSubscriptions && plans.length > 0 && (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {plans.map((p) => {
              const features = Array.isArray(p.features) ? (p.features as string[]) : [];
              return (
                <Card
                  key={p.id}
                  className={`flex flex-col justify-between gap-4 ${p.isFeatured ? "border-accent ring-1 ring-accent" : ""}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                        {PLAN_INTERVAL_LABELS[p.interval]}
                      </span>
                      {p.isFeatured && (
                        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent-text">
                          محبوب‌ترین
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-black">{p.name}</h3>
                    <p className="text-xl font-black text-accent-text">{formatMoney(p.priceRials, "TOMAN")}</p>
                    <ul className="space-y-1.5 pt-2 text-xs text-muted">
                      {features.slice(0, 4).map((f, idx) => (
                        <li key={idx} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <ButtonLink href="/register-salon" size="sm" variant={p.isFeatured ? "primary" : "secondary"} className="w-full">
                    شروع با این پلن
                  </ButtonLink>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 7. LATEST BLOG POSTS */}
      {posts.length > 0 && (
        <section className="space-y-6" aria-labelledby="home-blog-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="home-blog-heading" className="text-2xl font-black md:text-3xl">
                مجله زیبایی و مراقبت مو و پوست
              </h2>
              <p className="mt-1 text-sm text-muted">جدیدترین مقالات، ترندها و نکات تخصصی از آرایشگران برتر مشهد</p>
            </div>
            <Link href="/blog" className="inline-flex items-center gap-1 text-sm font-bold text-accent-text hover:underline">
              همه مقالات وبلاگ
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
