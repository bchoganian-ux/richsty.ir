// Structured data (JSON-LD). Pure functions: only fields the admin actually filled are emitted — nothing invented.
import type { SiteSettings } from "@/lib/cms/schema";

/** JSON for a <script type="application/ld+json">: "<" escaped so text can never close the script tag. */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

// WorkingDay.day: 0 = Saturday … 6 = Friday (Iranian week).
const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/** +98 international form of a normalized Iranian number (09…, 021…). */
export function intlPhone(p: string) {
  return /^0\d{9,10}$/.test(p) ? `+98${p.slice(1)}` : p;
}

/**
 * HairSalon (a LocalBusiness) for the home page, or null when the admin has not entered real contact data yet
 * (needs a phone or an address). No rating, price range, geo or image unless real data exists for them.
 */
export function localBusinessJsonLd(s: SiteSettings, url: string): Record<string, unknown> | null {
  if (!s.phone && !s.address) return null;
  const ld: Record<string, unknown> = { "@context": "https://schema.org", "@type": "HairSalon", name: s.businessName, url };
  if (s.seoDescription) ld.description = s.seoDescription;
  if (s.phone) ld.telephone = intlPhone(s.phone);
  if (s.email) ld.email = s.email;
  if (s.address) ld.address = { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "IR" };
  const open = s.workingHours.filter((d) => !d.closed);
  if (s.workingHours.length === 7 && open.length)
    ld.openingHoursSpecification = open.map((d) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: `https://schema.org/${DAYS[d.day]}`, opens: d.open, closes: d.close }));
  if (s.socialLinks.length) ld.sameAs = s.socialLinks.map((l) => l.url);
  return ld;
}
