import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { bookableDates, getBookingSettings, getSlots, resolveItem, stylistsForItem } from "@/lib/booking/service";
import { formatTehranTime, isDateString } from "@/lib/booking/time";
import { formatDuration, formatMoney } from "@/lib/money";
import { PageShell } from "@/components/content/page-shell";
import { Card } from "@/components/ui/card";
import { DateLinks } from "@/components/booking/date-picker";
import { BookingSlotForm } from "@/components/booking/slot-form";

export const metadata: Metadata = { title: "رزرو نوبت", robots: { index: false } };

type Search = { salon?: string; service?: string; package?: string; stylist?: string; date?: string };
const slugOk = (s?: string) => !!s && /^[a-z0-9-]{2,80}$/.test(s);

function qs(p: Search) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) sp.set(k, v);
  return `/book?${sp.toString()}`;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="space-y-3">
      <h2 id={`step-${n}`} className="font-bold">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const p: Search = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Search;
  const { forbidden } = await requireRolePage(["CUSTOMER"], qs(p));
  if (forbidden)
    return (
      <PageShell title="رزرو نوبت">
        <Card className="text-muted" data-testid="forbidden">رزرو آنلاین فقط با حساب مشتری ممکن است.</Card>
      </PageShell>
    );
  const settings = await getBookingSettings();
  const activeSalon = slugOk(p.salon)
    ? await db.salon.findFirst({ where: { slug: p.salon!, status: "ACTIVE" }, select: { id: true, name: true, slug: true, neighborhood: true } })
    : null;

  // Step 1: what to book.
  const ref = slugOk(p.service)
    ? await db.service.findUnique({ where: { slug: p.service! }, select: { id: true } }).then((s) => (s ? { serviceId: s.id } : null))
    : slugOk(p.package)
      ? await db.package.findUnique({ where: { slug: p.package! }, select: { id: true } }).then((x) => (x ? { packageId: x.id } : null))
      : null;
  const item = ref ? await resolveItem(ref) : null;
  if (!item) {
    const [services, packages] = await Promise.all([
      db.service.findMany({
        where: {
          isActive: true,
          isBookable: true,
          priceRials: { not: null },
          durationMin: { not: null },
          stylists: { some: activeSalon ? { stylist: { salonId: activeSalon.id } } : {} },
          ...(activeSalon ? { OR: [{ salonId: activeSalon.id }, { salonId: null }] } : {}),
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { slug: true, name: true, priceRials: true, durationMin: true, salon: { select: { name: true } } },
      }),
      activeSalon
        ? Promise.resolve([])
        : db.package.findMany({ where: { isActive: true, isBookable: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { slug: true, name: true, priceRials: true } }),
    ]);
    return (
      <PageShell title={activeSalon ? `رزرو نوبت در ${activeSalon.name}` : "رزرو نوبت"} wide>
        {activeSalon && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
            <span>
              سالن انتخاب‌شده: <strong>{activeSalon.name}</strong> ({activeSalon.neighborhood || "مشهد"})
            </span>
            <Link href="/book" className="text-xs text-accent-text underline">
              نمایش همه سالن‌ها
            </Link>
          </div>
        )}
        <Step n={1} title="انتخاب خدمت">
          {services.length + packages.length === 0 ? (
            <Card className="text-muted" data-testid="book-empty">در حال حاضر خدمتی برای رزرو آنلاین تعریف نشده است.</Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="book-items">
              {services.map((s) => (
                <li key={`s-${s.slug}`}>
                  <Link href={qs({ ...(activeSalon ? { salon: activeSalon.slug } : {}), service: s.slug })} className="block rounded-2xl border border-border bg-surface p-4 hover:border-accent">
                    <span className="font-medium">{s.name}</span>
                    {s.salon && <span className="mt-0.5 block text-xs text-accent-text">{s.salon.name}</span>}
                    <span className="mt-1 block text-xs text-muted">{formatMoney(s.priceRials ?? 0n, settings.priceDisplayUnit)} · {formatDuration(s.durationMin ?? 0)}</span>
                  </Link>
                </li>
              ))}
              {packages.map((x) => (
                <li key={`p-${x.slug}`}>
                  <Link href={qs({ package: x.slug })} className="block rounded-2xl border border-border bg-surface p-4 hover:border-accent">
                    <span className="font-medium">پکیج: {x.name}</span>
                    <span className="mt-1 block text-xs text-muted">{formatMoney(x.priceRials, settings.priceDisplayUnit)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Step>
      </PageShell>
    );
  }

  const itemParam: Search = { ...(activeSalon ? { salon: activeSalon.slug } : {}), ...(item.kind === "service" ? { service: item.slug } : { package: item.slug }) };
  const stylists = await stylistsForItem(item, db, activeSalon?.id);
  const stylist = stylists.find((s) => s.id === p.stylist);
  const dates = stylist ? await bookableDates() : [];
  const date = stylist && p.date && isDateString(p.date) && dates.includes(p.date) ? p.date : undefined;
  const slots = stylist && date ? await getSlots(stylist.id, item, date) : [];

  return (
    <PageShell title="رزرو نوبت" wide>
      <div className="space-y-8">
        <Card className="flex flex-wrap items-center justify-between gap-3" data-testid="book-summary">
          <div>
            <p className="font-bold">{item.name}</p>
            <p className="text-sm text-muted">
              {formatMoney(item.priceRials, settings.priceDisplayUnit)} · {formatDuration(item.durationMin)}
            </p>
          </div>
          <Link href="/book" className="text-sm text-accent-text underline underline-offset-4">
            تغییر خدمت
          </Link>
        </Card>

        <Step n={2} title="انتخاب آرایشگر">
          {stylists.length === 0 ? (
            <Card className="text-muted">در حال حاضر آرایشگری برای این خدمت نوبت آنلاین نمی‌دهد.</Card>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="stylist-list">
              {stylists.map((s) => (
                <li key={s.id}>
                  <Link
                    href={qs({ ...itemParam, stylist: s.id })}
                    aria-current={s.id === stylist?.id ? "true" : undefined}
                    className={s.id === stylist?.id ? "inline-block rounded-xl border border-accent bg-accent px-4 py-2 text-sm text-accent-fg" : "inline-block rounded-xl border border-border bg-surface px-4 py-2 text-sm hover:bg-surface-2"}
                  >
                    {s.teamMember?.isPublished ? s.teamMember.displayName : s.name}
                    {s.lineTitle && <span className="ms-1 text-xs opacity-80">({s.lineTitle})</span>}
                    {s.salon && !activeSalon && <span className="ms-1 text-xs opacity-75">· {s.salon.name}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Step>

        {stylist && (
          <Step n={3} title="انتخاب روز">
            <DateLinks dates={dates} selected={date} href={(d) => qs({ ...itemParam, stylist: stylist.id, date: d })} />
          </Step>
        )}

        {stylist && date && (
          <Step n={4} title="انتخاب ساعت و ثبت">
            {slots.length === 0 ? (
              <Card className="text-muted" data-testid="no-slots">در این روز زمان خالی وجود ندارد. روز دیگری را انتخاب کنید.</Card>
            ) : (
              <BookingSlotForm
                slots={slots.map((s) => ({ iso: s.toISOString(), label: formatTehranTime(s) }))}
                hidden={{ stylistId: stylist.id, ...(item.kind === "service" ? { serviceId: item.id } : { packageId: item.id }) }}
              />
            )}
          </Step>
        )}
      </div>
    </PageShell>
  );
}
