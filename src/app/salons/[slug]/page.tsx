import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, MapPin, Phone, Scissors, Sparkles, UserRound } from "lucide-react";
import { getPublicSalonBySlug } from "@/lib/salons/queries";
import { SALON_GENDER_LABELS } from "@/lib/salons/schema";
import { formatDuration, formatMoney } from "@/lib/money";
import { toPersianDigits } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const salon = await getPublicSalonBySlug(slug);
  if (!salon) return { title: "سالن پیدا نشد" };
  return {
    title: `${salon.name} | ${SALON_GENDER_LABELS[salon.gender]} در ${salon.neighborhood || "مشهد"}`,
    description: salon.description || `رزرو آنلاین نوبت در ${salon.name} (${salon.city}، ${salon.neighborhood || ""})`,
  };
}

export default async function SalonDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const salon = await getPublicSalonBySlug(slug);
  if (!salon) notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8">
      {/* Salon Hero Banner */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
        <div className="relative h-56 w-full bg-surface-2 md:h-72">
          {salon.coverUpload ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/media/${salon.coverUpload.path}`}
              alt={salon.coverUpload.alt || salon.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-l from-accent/20 via-surface-2 to-surface">
              {salon.gender === "WOMEN" ? (
                <Sparkles className="h-16 w-16 text-accent-text/50" />
              ) : (
                <Scissors className="h-16 w-16 text-accent-text/50" />
              )}
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-5 start-5 end-5 flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <span className="inline-block rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-fg">
                {SALON_GENDER_LABELS[salon.gender]}
              </span>
              <h1 className="mt-2 text-2xl font-black md:text-4xl">{salon.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-white/90">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4" />
                  {salon.city}، {salon.neighborhood} {salon.address ? `— ${salon.address}` : ""}
                </span>
              </p>
            </div>
            <ButtonLink href={`/book?salon=${salon.slug}`} size="lg">
              <CalendarCheck className="h-5 w-5" />
              رزرو نوبت آنلاین
            </ButtonLink>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="max-w-3xl space-y-1">
            {salon.description && <p className="text-sm leading-relaxed text-muted">{salon.description}</p>}
            <p className="text-xs text-muted">مدیریت سالن: {salon.owner.name}</p>
          </div>
          {salon.phone && (
            <a
              href={`tel:${salon.phone}`}
              dir="ltr"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-2 text-sm font-bold hover:border-accent"
            >
              <Phone className="h-4 w-4 text-accent-text" />
              {toPersianDigits(salon.phone)}
            </a>
          )}
        </div>
      </section>

      {/* Stylists & Lines */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-black">آرایشگران و لاین‌های تخصصی سالن</h2>
            <p className="text-sm text-muted">آرایشگر یا لاین مورد نظر خود را انتخاب کنید و مستقیماً وقت بگیرید</p>
          </div>
        </div>

        {salon.members.length === 0 ? (
          <Card className="text-sm text-muted">هنوز آرایشگری برای این سالن ثبت نشده است.</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {salon.members.map((m) => (
              <Card key={m.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    {m.teamMember?.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/media/${m.teamMember.photo.thumbPath || m.teamMember.photo.path}`}
                        alt={m.name}
                        className="h-14 w-14 rounded-2xl object-cover ring-1 ring-border"
                      />
                    ) : (
                      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-accent-text">
                        <UserRound className="h-7 w-7" />
                      </div>
                    )}
                    <div>
                      <h3 className="font-bold">{m.teamMember?.displayName || m.name}</h3>
                      {m.lineTitle && (
                        <span className="inline-block rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-medium text-accent-text">
                          {m.lineTitle}
                        </span>
                      )}
                    </div>
                  </div>
                  {m.teamMember?.bio && <p className="text-xs leading-relaxed text-muted">{m.teamMember.bio}</p>}
                  {m.stylistServices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.stylistServices.slice(0, 4).map((ss) => (
                        <span key={ss.service.id} className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] text-muted">
                          {ss.service.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {m.stylistServices[0] && (
                  <ButtonLink
                    href={`/book?salon=${salon.slug}&service=${m.stylistServices[0].service.slug}&stylist=${m.id}`}
                    size="sm"
                    variant="secondary"
                    className="w-full"
                  >
                    رزرو وقت با {m.name}
                  </ButtonLink>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Services */}
      <section className="space-y-4">
        <h2 className="text-2xl font-black">خدمات و تعرفه‌های سالن</h2>
        {salon.services.length === 0 ? (
          <Card className="text-sm text-muted">هنوز خدمتی برای این سالن ثبت نشده است.</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {salon.services.map((s) => (
              <Card key={s.id} className="flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-bold">{s.name}</h3>
                  {s.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{s.description}</p>}
                </div>
                <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
                  <div>
                    <p className="font-bold text-accent-text">
                      {s.priceRials != null ? formatMoney(s.priceRials, "TOMAN") : "توافقی"}
                    </p>
                    {s.durationMin != null && <p className="text-xs text-muted">{formatDuration(s.durationMin)}</p>}
                  </div>
                  {s.isBookable && s.priceRials != null && s.durationMin != null && s.stylists.length > 0 && (
                    <ButtonLink href={`/book?salon=${salon.slug}&service=${s.slug}`} size="sm">
                      رزرو
                    </ButtonLink>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Salon Portfolio */}
      {salon.portfolio.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black">نمونه‌کارهای قبل و بعد این سالن</h2>
            <Link href="/portfolio" className="text-sm text-accent-text hover:underline">
              همه نمونه‌کارها ←
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {salon.portfolio.map((item) => (
              <Link
                key={item.id}
                href={`/portfolio/${item.id}`}
                className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:border-accent"
              >
                <div className="grid grid-cols-2 gap-0.5 bg-border">
                  {item.publicBefore && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/media/${item.publicBefore.thumbPath || item.publicBefore.path}`}
                      alt={`قبل - ${item.serviceName}`}
                      className="h-36 w-full object-cover"
                    />
                  )}
                  {item.publicAfter && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/media/${item.publicAfter.thumbPath || item.publicAfter.path}`}
                      alt={`بعد - ${item.serviceName}`}
                      className="h-36 w-full object-cover"
                    />
                  )}
                </div>
                <div className="p-3">
                  <p className="font-bold text-sm">{item.serviceName}</p>
                  {item.stylist && <p className="text-xs text-muted">اجرا: {item.stylist.name}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
