import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/cms/schema";
import { intlPhone, jsonLd, localBusinessJsonLd } from "@/lib/seo-jsonld";

const base = { ...DEFAULT_SETTINGS };

describe("LocalBusiness JSON-LD", () => {
  it("is not emitted until the admin enters a phone or an address (no fake business data)", () => {
    expect(localBusinessJsonLd(base, "https://example.test/")).toBeNull();
    expect(localBusinessJsonLd({ ...base, email: "a@b.ir", socialLinks: [{ label: "x", url: "https://x.test" }] }, "https://example.test/")).toBeNull();
  });

  it("contains only the fields that were filled", () => {
    const ld = localBusinessJsonLd({ ...base, phone: "02188776655" }, "https://example.test/")!;
    expect(ld).toEqual({ "@context": "https://schema.org", "@type": "HairSalon", name: base.businessName, url: "https://example.test/", telephone: "+982188776655" });
    for (const k of ["aggregateRating", "priceRange", "geo", "image", "address", "openingHoursSpecification", "description"]) expect(ld).not.toHaveProperty(k);
  });

  it("maps address, hours (Saturday-first week, closed days skipped), social links and SEO description", () => {
    const hours = Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 6, open: "09:00", close: "20:00" }));
    const ld = localBusinessJsonLd(
      { ...base, address: "تهران، خیابان نمونه", email: "info@salon.ir", seoDescription: "توضیح", workingHours: hours, socialLinks: [{ label: "اینستاگرام", url: "https://instagram.com/x" }] },
      "https://example.test/",
    )!;
    expect(ld.address).toEqual({ "@type": "PostalAddress", streetAddress: "تهران، خیابان نمونه", addressCountry: "IR" });
    const spec = ld.openingHoursSpecification as { dayOfWeek: string }[];
    expect(spec).toHaveLength(6);
    expect(spec[0]).toEqual({ "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Saturday", opens: "09:00", closes: "20:00" });
    expect(spec.map((s) => s.dayOfWeek)).not.toContain("https://schema.org/Friday");
    expect(ld).toMatchObject({ email: "info@salon.ir", description: "توضیح", sameAs: ["https://instagram.com/x"] });
  });

  it("escapes < so text can never close the script tag", () => {
    expect(jsonLd({ a: "</script><script>alert(1)</script>" })).not.toContain("<");
    expect(intlPhone("09121234567")).toBe("+989121234567");
  });
});
