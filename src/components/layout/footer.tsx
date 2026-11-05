import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getMenu, getSiteSettings } from "@/lib/cms/queries";
import { getLegalLinks, getPublishedBadges } from "@/lib/cms/content-queries";
import Link from "next/link";
import { WEEKDAYS } from "@/lib/cms/schema";
import { toPersianDigits } from "@/lib/format";
import { Logo } from "./logo";
import { MenuLink } from "./menu-link";

export async function Footer() {
  const [s, links, legal, badges] = await Promise.all([getSiteSettings(), getMenu("FOOTER"), getLegalLinks(), getPublishedBadges()]);
  const year = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric" }).format(new Date());
  return (
    <footer className="mt-24 border-t border-border bg-surface" data-testid="site-footer">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo />
          <p className="font-bold" data-testid="footer-business-name">
            {s.businessName}
          </p>
          <p className="text-sm text-muted">{s.tagline}</p>
          {s.footerText && <p className="whitespace-pre-line text-sm text-muted">{s.footerText}</p>}
        </div>

        <div className="space-y-3 text-sm">
          <h2 className="font-bold">تماس با ما</h2>
          <ul className="space-y-2 text-muted">
            {s.phone && (
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`tel:${s.phone}`} dir="ltr" className="hover:text-text" data-testid="footer-phone">
                  {toPersianDigits(s.phone)}
                </a>
              </li>
            )}
            {s.email && (
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`mailto:${s.email}`} dir="ltr" className="break-all hover:text-text">
                  {s.email}
                </a>
              </li>
            )}
            {s.address && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{s.address}</span>
              </li>
            )}
          </ul>
          {s.socialLinks.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="شبکه‌های اجتماعی">
              {s.socialLinks.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg border border-border px-3 py-1 text-muted hover:bg-surface-2 hover:text-text">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 text-sm">
          {s.workingHours.length === 7 && (
            <>
              <h2 className="flex items-center gap-2 font-bold">
                <Clock className="h-4 w-4" aria-hidden />
                ساعات کاری
              </h2>
              <dl className="space-y-1 text-muted" data-testid="footer-hours">
                {s.workingHours.map((d) => (
                  <div key={d.day} className="flex justify-between gap-4">
                    <dt>{WEEKDAYS[d.day]}</dt>
                    <dd>{d.closed ? "تعطیل" : toPersianDigits(`${d.open} تا ${d.close}`)}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>

        <div className="space-y-3 text-sm">
          {links.length > 0 && (
            <nav aria-label="لینک‌های فوتر" data-testid="footer-nav">
              <h2 className="mb-3 font-bold">لینک‌ها</h2>
              <ul className="space-y-2">
                {links.map((l) => (
                  <li key={l.id}>
                    <MenuLink item={l} className="text-muted hover:text-text" />
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <p>
            <Link href="/careers" className="text-muted hover:text-text" data-testid="footer-careers">
              همکاری با ما
            </Link>
          </p>
          {legal.length > 0 && (
            <nav aria-label="قوانین و مقررات" data-testid="footer-legal">
              <h2 className="mb-3 font-bold">قوانین و مقررات</h2>
              <ul className="space-y-2">
                {legal.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/p/${p.slug}`} className="text-muted hover:text-text">
                      {p.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {/* Only real badges the admin has uploaded and published. */}
          {badges.length > 0 && (
            <ul className="flex flex-wrap gap-3" aria-label="نمادهای اعتماد" data-testid="footer-badges">
              {badges.map((b) => {
                // eslint-disable-next-line @next/next/no-img-element -- our own resized WebP from /media
                const img = <img src={b.imageUrl} alt={b.alt} title={b.title} loading="lazy" className="h-20 w-20 rounded-lg border border-border bg-surface object-contain p-1" />;
                return (
                  <li key={b.id}>
                    {b.linkUrl ? (
                      <a href={b.linkUrl} target="_blank" rel="noopener noreferrer">
                        {img}
                      </a>
                    ) : (
                      img
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted">
        © {year} {s.businessName}. همه حقوق محفوظ است.
      </div>
    </footer>
  );
}
