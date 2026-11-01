// npm run catalog:add-services — adds the owner's service list (2026-11-02) to the database in DATABASE_URL.
// Price and duration are left empty on purpose (owner: "not decided yet"): the site shows «تعیین نشده» and the
// services cannot be booked until an admin sets both in /admin/catalog/services. Idempotent: existing slugs are skipped.
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATEGORY_ICON_NAMES } from "../src/lib/catalog/icons";

export const OWNER_SERVICES: { name: string; slug: string; icon: string }[] = [
  { name: "مدل مو کلاسیک", slug: "classic-haircut", icon: "scissors" },
  { name: "مدل مو فشن", slug: "fashion-haircut", icon: "wand" },
  { name: "فیشیال پوست", slug: "skin-facial", icon: "smile" },
  { name: "کراتین", slug: "keratin", icon: "droplet" },
  { name: "ابرو مدل نچرال", slug: "natural-eyebrows", icon: "eye" },
  { name: "ابرو مدل فانتزی", slug: "fantasy-eyebrows", icon: "brush" },
  { name: "پروتز", slug: "hair-prosthesis", icon: "user" },
  { name: "گریم داماد", slug: "groom-makeup", icon: "crown" },
  { name: "مدل های ژورنالی", slug: "editorial-styles", icon: "camera" },
  { name: "مدل استایل ریش بلند", slug: "long-beard-styling", icon: "beard" },
  { name: "فر مو موقت", slug: "temporary-curls", icon: "wind" },
  { name: "فر مو سه ماهه", slug: "three-month-perm", icon: "waves" },
  { name: "ترمیم مو", slug: "hair-restoration", icon: "sprout" },
  { name: "ترمیم مو های آسیب دیده", slug: "damaged-hair-repair", icon: "bandage" },
  { name: "بوتاکس مو", slug: "hair-botox", icon: "syringe" },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  for (const s of OWNER_SERVICES) if (!CATEGORY_ICON_NAMES.includes(s.icon)) throw new Error(`Unknown icon ${s.icon}`);
  const db = new PrismaClient({ adapter: new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://")) });
  try {
    const max = await db.service.aggregate({ _max: { sortOrder: true } });
    let order = (max._max.sortOrder ?? -1) + 1;
    let added = 0;
    for (const s of OWNER_SERVICES) {
      const exists = await db.service.findFirst({ where: { OR: [{ slug: s.slug }, { name: s.name }] }, select: { id: true } });
      if (exists) {
        console.log(`skip (exists): ${s.slug}`);
        continue;
      }
      const created = await db.service.create({ data: { name: s.name, slug: s.slug, icon: s.icon, priceRials: null, durationMin: null, sortOrder: order++ } });
      await db.auditLog.create({ data: { action: "catalog.created", targetType: "Service", targetId: created.id, meta: { name: s.name, source: "scripts/add-owner-services.ts" } } });
      added++;
    }
    console.log(`added ${added}, skipped ${OWNER_SERVICES.length - added}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
