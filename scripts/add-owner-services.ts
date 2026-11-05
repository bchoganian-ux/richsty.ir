// npm run catalog:add-services — applies the owner's service list to the database in DATABASE_URL.
// 2026-11-02: first list (15 services, no prices). 2026-11-05: prices and durations from the owner's Word file
// "ارش آپدیت سایت.docx" (prices given in toman → stored in rials × 10), renames, new services, and services that
// are no longer on the list are DEACTIVATED (never deleted: bookings and history may point to them).
// Idempotent: run it again and nothing changes. Matching is by slug (renamed services list their old slug).
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATEGORY_ICON_NAMES } from "../src/lib/catalog/icons";

const toman = (t: number) => BigInt(t) * 10n; // rials

type Entry = { slug: string; oldSlugs?: string[]; name: string; icon: string; durationMin: number; priceRials: bigint };

/** The active catalog, in display order. */
export const OWNER_SERVICES: Entry[] = [
  { slug: "classic-haircut", name: "مدل مو کلاسیک", icon: "scissors", durationMin: 60, priceRials: toman(500_000) },
  { slug: "fashion-haircut", name: "مدل مو فشن", icon: "star", durationMin: 60, priceRials: toman(500_000) },
  { slug: "skin-facial", name: "فیشیال پوست عادی", icon: "smile", durationMin: 90, priceRials: toman(800_000) },
  { slug: "skin-facial-special", name: "فیشیال پوست ویژه", icon: "flower", durationMin: 180, priceRials: toman(1_500_000) },
  { slug: "keratin", name: "کراتین", icon: "droplet", durationMin: 120, priceRials: toman(2_500_000) },
  { slug: "eyebrows", oldSlugs: ["natural-eyebrows"], name: "ابرو", icon: "eye", durationMin: 15, priceRials: toman(150_000) },
  { slug: "natural-hair-color", name: "رنگ مدل نچرال", icon: "palette", durationMin: 180, priceRials: toman(1_500_000) },
  { slug: "fantasy-hair-color", name: "رنگ مدل فانتزی", icon: "paintbrush", durationMin: 180, priceRials: toman(3_000_000) },
  { slug: "hair-prosthesis", name: "پروتز", icon: "user", durationMin: 60, priceRials: toman(7_000_000) },
  { slug: "scalp-prosthesis", name: "پروتز سر", icon: "layers", durationMin: 120, priceRials: toman(1_500_000) },
  { slug: "groom-makeup", name: "گریم داماد", icon: "crown", durationMin: 180, priceRials: toman(5_000_000) },
  { slug: "groom-makeup-special", name: "گریم داماد ویژه", icon: "award", durationMin: 180, priceRials: toman(10_000_000) },
  { slug: "editorial-styles", name: "مدل ژورنالی", icon: "camera", durationMin: 60, priceRials: toman(700_000) },
  { slug: "long-beard-styling", name: "استایل ریش بلند", icon: "beard", durationMin: 30, priceRials: toman(300_000) },
  { slug: "temporary-curls", name: "فر مو موقت", icon: "waves", durationMin: 120, priceRials: toman(1_500_000) },
  { slug: "massage", name: "ماساژ", icon: "massage", durationMin: 30, priceRials: toman(1_000_000) },
  { slug: "hair-botox", name: "بوتاکس مو", icon: "syringe", durationMin: 40, priceRials: toman(1_500_000) }, // owner update 2026-11-05: 40 min, 1,500,000 toman
];

/** Earlier services that are not on the current list: kept, but hidden from the site (isActive = false). */
export const RETIRED_SLUGS = ["fantasy-eyebrows", "three-month-perm", "hair-restoration", "damaged-hair-repair"];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  for (const s of OWNER_SERVICES) if (!CATEGORY_ICON_NAMES.includes(s.icon)) throw new Error(`Unknown icon ${s.icon}`);
  const db = new PrismaClient({ adapter: new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://")) });
  const log = (action: string, id: string, meta: object) =>
    db.auditLog.create({ data: { action, targetType: "Service", targetId: id, meta: { ...meta, source: "scripts/add-owner-services.ts" } } });
  try {
    const counts = { created: 0, updated: 0, unchanged: 0, retired: 0 };
    for (const [i, s] of OWNER_SERVICES.entries()) {
      const existing = await db.service.findFirst({ where: { slug: { in: [s.slug, ...(s.oldSlugs ?? [])] } } });
      const data = { slug: s.slug, name: s.name, icon: s.icon, durationMin: s.durationMin, priceRials: s.priceRials, isActive: true, sortOrder: i };
      if (!existing) {
        const c = await db.service.create({ data });
        await log("catalog.created", c.id, { name: s.name, priceRials: s.priceRials.toString(), durationMin: s.durationMin });
        counts.created++;
        continue;
      }
      const same = existing.slug === s.slug && existing.name === s.name && existing.icon === s.icon && existing.durationMin === s.durationMin && existing.priceRials === s.priceRials && existing.isActive && existing.sortOrder === i;
      if (same) {
        counts.unchanged++;
        continue;
      }
      await db.service.update({ where: { id: existing.id }, data });
      await log("catalog.updated", existing.id, {
        name: { from: existing.name, to: s.name },
        slug: { from: existing.slug, to: s.slug },
        priceRials: { from: existing.priceRials?.toString() ?? null, to: s.priceRials.toString() },
        durationMin: { from: existing.durationMin, to: s.durationMin },
      });
      counts.updated++;
    }
    for (const slug of RETIRED_SLUGS) {
      const r = await db.service.findUnique({ where: { slug } });
      if (r?.isActive) {
        await db.service.update({ where: { id: r.id }, data: { isActive: false, isFeatured: false } });
        await log("catalog.updated", r.id, { name: r.name, isActive: { from: true, to: false } });
        counts.retired++;
      }
    }
    console.log(counts);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
