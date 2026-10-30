import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { WEEKDAYS, type SiteSettings } from "@/lib/cms/schema";
import { toPersianDigits } from "@/lib/format";

/** Contact info from site settings; shows only what the admin has filled in. */
export function ContactDetails({ settings: s, headingLevel = "h2" }: { settings: SiteSettings; headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;
  const hasContact = s.phone || s.email || s.address;
  return (
    <div className="space-y-6" data-testid="contact-details">
      <div className="space-y-3">
        <H className="font-bold">راه‌های ارتباطی</H>
        {hasContact ? (
          <ul className="space-y-2 text-sm text-muted">
            {s.phone && (
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`tel:${s.phone}`} dir="ltr" className="hover:text-text">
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
        ) : (
          <p className="text-sm text-muted">اطلاعات تماس هنوز توسط مدیر ثبت نشده است.</p>
        )}
      </div>
      {s.workingHours.length === 7 && (
        <div className="space-y-3">
          <H className="flex items-center gap-2 font-bold">
            <Clock className="h-4 w-4" aria-hidden />
            ساعات کاری
          </H>
          <dl className="max-w-xs space-y-1 text-sm text-muted">
            {s.workingHours.map((d) => (
              <div key={d.day} className="flex justify-between gap-4">
                <dt>{WEEKDAYS[d.day]}</dt>
                <dd>{d.closed ? "تعطیل" : toPersianDigits(`${d.open} تا ${d.close}`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
