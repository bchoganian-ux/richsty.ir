// Idempotent seed: first Super Administrator (from .env, only if none exists) and
// placeholder CMS content (only where nothing exists yet; never overwrites admin edits).
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "../src/generated/prisma/client";

const url = process.env.DATABASE_URL!.replace(/^mysql:\/\//, "mariadb://");
const db = new PrismaClient({ adapter: new PrismaMariaDb(url) });

async function seedAdmin() {
  const existing = await db.user.count({ where: { role: "SUPER_ADMIN" } });
  if (existing > 0) {
    console.log("A Super Administrator already exists. Nothing to do.");
    return;
  }
  const name = process.env.SEED_ADMIN_NAME || "مدیر سایت";
  const phone = process.env.SEED_ADMIN_PHONE;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!phone || !/^09\d{9}$/.test(phone)) throw new Error("Set SEED_ADMIN_PHONE (09xxxxxxxxx) in .env");
  if (!password || password.length < 12 || password === "choose-a-long-unique-password")
    throw new Error("Set a strong SEED_ADMIN_PASSWORD (12+ chars) in .env");
  const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const user = await db.user.create({ data: { name, phone, passwordHash, role: "SUPER_ADMIN" } });
  await db.auditLog.create({ data: { action: "user.role_changed", targetType: "User", targetId: user.id, meta: { to: "SUPER_ADMIN", via: "seed" } } });
  console.log(`Super Administrator created for ${phone}. Remove SEED_ADMIN_PASSWORD from .env now.`);
}

const PLACEHOLDER = "متن نمونه – از پنل مدیریت ویرایش کنید.";

async function seedCms() {
  await db.siteSetting.upsert({
    where: { id: "site" },
    update: {},
    create: { id: "site", businessName: "ریچ استایل", tagline: "سالن تخصصی آرایش و پیرایش", footerText: PLACEHOLDER, workingHours: [], socialLinks: [] },
  });
  const menus = [
    {
      location: "HEADER" as const,
      items: [
        { label: "خانه", href: "/" },
        { label: "خدمات", href: "/services" },
        { label: "فروشگاه", href: "/shop" },
        { label: "تیم ما", href: "/team" },
        { label: "درباره ما", href: "/about" },
        { label: "تماس با ما", href: "/contact" },
      ],
    },
    { location: "FOOTER" as const, items: [{ label: "خانه", href: "/" }, { label: "ورود", href: "/login" }, { label: "ثبت‌نام", href: "/register" }] },
  ];
  for (const { location, items } of menus) {
    if ((await db.menuItem.count({ where: { location } })) > 0) continue;
    await db.menuItem.createMany({ data: items.map((i, sortOrder) => ({ ...i, location, sortOrder })) });
    console.log(`Default ${location} menu created.`);
  }
  // Upgrade an untouched Phase 2A header (only "خانه") with the Phase 2B pages.
  const header = await db.menuItem.findMany({ where: { location: "HEADER" } });
  if (header.length === 1 && header[0].href === "/") {
    const extra = menus[0].items.slice(1).filter((i) => i.href !== "/services" && i.href !== "/shop");
    await db.menuItem.createMany({ data: extra.map((i, k) => ({ ...i, location: "HEADER" as const, sortOrder: header[0].sortOrder + 1 + k })) });
    console.log("Header menu: added team/about/contact links.");
  }
  // Upgrade an untouched Phase 2B header (home, team, about, contact) with services + shop.
  const h2 = await db.menuItem.findMany({ where: { location: "HEADER" }, orderBy: { sortOrder: "asc" } });
  if (h2.map((i) => i.href).join(" ") === "/ /team /about /contact") {
    await db.menuItem.updateMany({ where: { location: "HEADER", href: { not: "/" } }, data: { sortOrder: { increment: 2 } } });
    await db.menuItem.createMany({
      data: [
        { location: "HEADER", label: "خدمات", href: "/services", sortOrder: h2[0].sortOrder + 1 },
        { location: "HEADER", label: "فروشگاه", href: "/shop", sortOrder: h2[0].sortOrder + 2 },
      ],
    });
    console.log("Header menu: added services/shop links.");
  }
}

const LEGAL_NOTE = "**متن نمونه – باید توسط مدیر و مشاور حقوقی بازبینی شود.** این متن هنوز نهایی نیست و تعهد حقوقی ایجاد نمی‌کند.";

const PAGES = [
  {
    slug: "about",
    kind: "ABOUT" as const,
    title: "درباره ما",
    isPublished: true,
    body: `${PLACEHOLDER}

## داستان ما
اینجا درباره سابقه و رویکرد مجموعه بنویسید.

## چرا ما
- نکته اول (نمونه)
- نکته دوم (نمونه)`,
  },
  { slug: "contact", kind: "CONTACT" as const, title: "تماس با ما", isPublished: true, body: "برای هماهنگی یا پرسش، از فرم زیر پیام بگذارید." },
  { slug: "terms", kind: "LEGAL" as const, title: "قوانین و شرایط استفاده", isPublished: false, body: `${LEGAL_NOTE}

## استفاده از سایت
(متن نمونه)` },
  { slug: "privacy", kind: "LEGAL" as const, title: "حریم خصوصی", isPublished: false, body: `${LEGAL_NOTE}

## اطلاعاتی که جمع‌آوری می‌کنیم
(متن نمونه)` },
  { slug: "cancellation-refund", kind: "LEGAL" as const, title: "قوانین لغو و بازپرداخت", isPublished: false, body: `${LEGAL_NOTE}

## لغو نوبت
(متن نمونه)

## بازپرداخت
(متن نمونه)` },
  { slug: "booking-rules", kind: "LEGAL" as const, title: "قوانین رزرو نوبت", isPublished: false, body: `${LEGAL_NOTE}

## رزرو و حضور
(متن نمونه)` },
  { slug: "wallet-payment", kind: "LEGAL" as const, title: "قوانین کیف پول و پرداخت", isPublished: false, body: `${LEGAL_NOTE}

## کیف پول
(متن نمونه)

## پرداخت
(متن نمونه)` },
];

const HOME_SECTIONS = [
  { type: "HERO" as const, title: "سالن تخصصی آرایش و پیرایش", subtitle: PLACEHOLDER, ctaLabel: "ساخت حساب کاربری", ctaHref: "/register" },
  { type: "INTRO" as const, title: "درباره مجموعه", body: `${PLACEHOLDER} معرفی کوتاه مجموعه را اینجا بنویسید.`, ctaLabel: "بیشتر بخوانید", ctaHref: "/about" },
  { type: "SERVICES_PLACEHOLDER" as const, title: "خدمات", subtitle: "فهرست خدمات و قیمت‌ها در فاز بعدی از پنل مدیریت اضافه می‌شود." },
  { type: "TEAM" as const, title: "تیم ما", subtitle: "آرایشگرها و متخصصان مجموعه" },
  { type: "PORTFOLIO" as const, title: "نمونه‌کارها", subtitle: "فقط با اجازه مشتری‌ها" },
  { type: "LATEST_POSTS" as const, title: "از وبلاگ" },
  { type: "CONTACT" as const, title: "تماس با ما", subtitle: "برای هماهنگی با ما در ارتباط باشید.", ctaLabel: "ارسال پیام", ctaHref: "/contact" },
];

async function seedContent() {
  // Pages: create missing slugs only; existing pages (and admin edits) are never touched.
  for (const [sortOrder, page] of PAGES.entries()) {
    const exists = await db.page.findUnique({ where: { slug: page.slug }, select: { id: true } });
    if (exists) continue;
    await db.page.create({ data: { ...page, sortOrder } });
    console.log(`Page "${page.slug}" created${page.isPublished ? "" : " (draft)"}.`);
  }
  if ((await db.homeSection.count()) === 0) {
    await db.homeSection.createMany({ data: HOME_SECTIONS.map((sec, sortOrder) => ({ ...sec, sortOrder })) });
    console.log("Default home sections created.");
  }
  // No team members, trust badges or testimonials are seeded: only real data, added by the admin.
  // Booking rules with the documented defaults (owner confirms later in /admin/booking-settings).
  // The catalog (services, prices, products) is intentionally left empty: the owner enters real data.
  await db.bookingSetting.upsert({ where: { id: "booking" }, update: {}, create: { id: "booking" } });
}

async function main() {
  await seedAdmin();
  await seedCms();
  await seedContent();
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
