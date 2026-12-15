import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { hash } from "@node-rs/argon2";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const db = new PrismaClient({ adapter: new PrismaMariaDb(connectionString) });
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");

async function ensureSampleImage(opts: {
  filename: string;
  alt: string;
  bg1: string;
  bg2: string;
  accent: string;
  label: string;
  sublabel: string;
  visibility?: "PUBLIC" | "PRIVATE";
}) {
  const existing = await db.upload.findUnique({ where: { path: opts.filename } });
  if (existing) return existing;

  const vis = opts.visibility ?? "PUBLIC";
  const dir = path.join(UPLOAD_DIR, vis === "PUBLIC" ? "public" : "private");
  await mkdir(dir, { recursive: true });

  const svg = `<svg width="960" height="600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${opts.bg1}" />
        <stop offset="100%" stop-color="${opts.bg2}" />
      </linearGradient>
    </defs>
    <rect width="960" height="600" fill="url(#g)" />
    <circle cx="820" cy="110" r="180" fill="${opts.accent}" fill-opacity="0.18" />
    <circle cx="140" cy="520" r="220" fill="${opts.accent}" fill-opacity="0.12" />
    <rect x="64" y="64" width="832" height="472" rx="32" fill="none" stroke="${opts.accent}" stroke-opacity="0.35" stroke-width="2" />
    <text x="480" y="290" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="bold" fill="#ffffff">${opts.label}</text>
    <text x="480" y="350" text-anchor="middle" font-family="sans-serif" font-size="24" fill="${opts.accent}">${opts.sublabel}</text>
  </svg>`;

  const buf = await sharp(Buffer.from(svg)).webp({ quality: 88 }).toBuffer();
  const fullPath = path.join(dir, opts.filename);
  await writeFile(fullPath, buf);

  return db.upload.create({
    data: {
      path: opts.filename,
      mime: "image/webp",
      width: 960,
      height: 600,
      bytes: buf.length,
      alt: opts.alt,
      visibility: vis,
    },
  });
}

async function main() {
  console.log("Seeding Mashhad Multi-Salon Marketplace...");

  const demoPasswordHash = await hash("Salon1234!", { memoryCost: 19456, timeCost: 2, parallelism: 1 });

  // 1. Site Settings (Mashhad Marketplace)
  await db.siteSetting.upsert({
    where: { id: "site" },
    create: {
      id: "site",
      businessName: "ریچ استایل مشهد",
      tagline: "پلتفرم جامع رزرو آنلاین بهترین آرایشگاه‌های زنانه و مردانه مشهد با پنل اختصاصی سالن‌ها و آرایشگران",
      phone: "05137654321",
      email: "info@richsty.ir",
      address: "مشهد، بلوار سجاد، پلتفرم جامع آرایشگاه‌های مشهد",
      workingHours: [
        { day: 0, closed: false, open: "09:00", close: "22:00" },
        { day: 1, closed: false, open: "09:00", close: "22:00" },
        { day: 2, closed: false, open: "09:00", close: "22:00" },
        { day: 3, closed: false, open: "09:00", close: "22:00" },
        { day: 4, closed: false, open: "09:00", close: "22:00" },
        { day: 5, closed: false, open: "09:00", close: "22:00" },
        { day: 6, closed: false, open: "10:00", close: "20:00" },
      ],
      socialLinks: [
        { label: "اینستاگرام", url: "https://instagram.com/richstyle.mashhad" },
        { label: "تلگرام", url: "https://t.me/richstyle_mashhad" },
      ],
      footerText: "سامانه هوشمند نوبت‌دهی و مدیریت آرایشگاه‌های زنانه و مردانه مشهد",
      seoTitle: "ریچ استایل مشهد | رزرو آنلاین آرایشگاه‌های زنانه و مردانه مشهد",
      seoDescription: "بهترین آرایشگاه‌های زنانه و مردانه مشهد را مقایسه کنید، نمونه‌کارها را ببینید و آنلاین نوبت بگیرید.",
    },
    update: {
      businessName: "ریچ استایل مشهد",
      tagline: "پلتفرم جامع رزرو آنلاین بهترین آرایشگاه‌های زنانه و مردانه مشهد با پنل اختصاصی سالن‌ها و آرایشگران",
      address: "مشهد، بلوار سجاد، پلتفرم جامع آرایشگاه‌های مشهد",
      footerText: "سامانه هوشمند نوبت‌دهی و مدیریت آرایشگاه‌های زنانه و مردانه مشهد",
      seoTitle: "ریچ استایل مشهد | رزرو آنلاین آرایشگاه‌های زنانه و مردانه مشهد",
      seoDescription: "بهترین آرایشگاه‌های زنانه و مردانه مشهد را مقایسه کنید، نمونه‌کارها را ببینید و آنلاین نوبت بگیرید.",
    },
  });

  // 2. Navigation Menus
  const headerItems = [
    { label: "خانه", href: "/", sortOrder: 0 },
    { label: "سالن‌های مشهد", href: "/salons", sortOrder: 1 },
    { label: "خدمات", href: "/services", sortOrder: 2 },
    { label: "نمونه‌کارها", href: "/portfolio", sortOrder: 3 },
    { label: "وبلاگ", href: "/blog", sortOrder: 4 },
    { label: "فروشگاه", href: "/shop", sortOrder: 5 },
    { label: "ثبت سالن", href: "/register-salon", sortOrder: 6 },
  ];
  await db.menuItem.deleteMany({ where: { location: "HEADER" } });
  await db.menuItem.createMany({
    data: headerItems.map((i) => ({ location: "HEADER", ...i, isActive: true, openInNewTab: false })),
  });

  const footerItems = [
    { label: "آرایشگاه‌های زنانه مشهد", href: "/salons?gender=WOMEN", sortOrder: 0 },
    { label: "آرایشگاه‌های مردانه مشهد", href: "/salons?gender=MEN", sortOrder: 1 },
    { label: "ثبت آرایشگاه شما", href: "/register-salon", sortOrder: 2 },
    { label: "رزرو نوبت آنلاین", href: "/book", sortOrder: 3 },
    { label: "درباره ما", href: "/about", sortOrder: 4 },
    { label: "تماس با ما", href: "/contact", sortOrder: 5 },
  ];
  await db.menuItem.deleteMany({ where: { location: "FOOTER" } });
  await db.menuItem.createMany({
    data: footerItems.map((i) => ({ location: "FOOTER", ...i, isActive: true, openInNewTab: false })),
  });

  // 3. Booking & Finance Monetization Settings
  await db.bookingSetting.upsert({
    where: { id: "booking" },
    create: { id: "booking", priceDisplayUnit: "TOMAN" },
    update: { priceDisplayUnit: "TOMAN" },
  });

  await db.financeSetting.upsert({
    where: { id: "finance" },
    create: {
      id: "finance",
      enableSubscriptions: true,
      enablePlatformCommission: true,
      platformCommissionPercent: 10,
      salonCommissionPercent: 30,
    },
    update: {
      enableSubscriptions: true,
      enablePlatformCommission: true,
      platformCommissionPercent: 10,
      salonCommissionPercent: 30,
    },
  });

  // 4. Subscription Plans (Weekly, Monthly, Yearly)
  const plansData = [
    {
      slug: "weekly-starter",
      name: "پلن هفتگی آزمایشی",
      interval: "WEEKLY" as const,
      durationDays: 7,
      priceRials: 1_900_000n, // 190,000 Toman
      maxStylists: 5,
      description: "مناسب برای شروع و تست سیستم نوبت‌دهی آنلاین در مشهد",
      features: ["صفحه اختصاصی سالن در مشهد", "تا ۵ آرایشگر و لاین زیرمجموعه", "تعیین درصد اختصاصی هر آرایشگر", "نوبت‌دهی آنلاین ۲۴ ساعته"],
      isActive: true,
      isFeatured: false,
      sortOrder: 0,
    },
    {
      slug: "monthly-pro",
      name: "پلن ماهانه حرفه‌ای",
      interval: "MONTHLY" as const,
      durationDays: 30,
      priceRials: 5_900_000n, // 590,000 Toman
      maxStylists: 15,
      description: "محبوب‌ترین انتخاب سالن‌های زیبایی و پیرایشگاه‌های مشهد",
      features: [
        "نمایش ویژه در سالن‌های برگزیده مشهد",
        "تا ۱۵ آرایشگر و لاین اجاره‌ای",
        "تنظیم دقیق درصد سهم سالن برای هر لاین",
        "گالری نمونه‌کار قبل و بعد با رضایت مشتری",
        "گزارش مالی و مدیریت نوبت‌ها",
      ],
      isActive: true,
      isFeatured: true,
      sortOrder: 1,
    },
    {
      slug: "yearly-vip",
      name: "پلن سالانه VIP",
      interval: "YEARLY" as const,
      durationDays: 365,
      priceRials: 49_000_000n, // 4,900,000 Toman
      maxStylists: null,
      description: "بیش از ۳۰٪ صرفه‌جویی برای سالن‌های بزرگ با لاین‌های متعدد",
      features: [
        "آرایشگر و لاین زیرمجموعه نامحدود",
        "جایگاه ثابت در صفحه اول سالن‌های مشهد",
        "کمیسیون پلتفرم ترجیحی",
        "پشتیبانی اختصاصی و مشاوره جذب مشتری",
      ],
      isActive: true,
      isFeatured: false,
      sortOrder: 2,
    },
  ];

  const createdPlans: Record<string, string> = {};
  for (const p of plansData) {
    const plan = await db.subscriptionPlan.upsert({
      where: { slug: p.slug },
      create: p,
      update: p,
    });
    createdPlans[p.slug] = plan.id;
  }

  // 5. Service Categories (Men & Women)
  const catMen =
    (await db.serviceCategory.findFirst({ where: { name: "پیرایش و گریم مردانه" } })) ??
    (await db.serviceCategory.create({ data: { name: "پیرایش و گریم مردانه", gender: "MEN", icon: "scissors", sortOrder: 1 } }));
  const catWomenHair =
    (await db.serviceCategory.findFirst({ where: { name: "مو، رنگ و کراتین زنانه" } })) ??
    (await db.serviceCategory.create({ data: { name: "مو، رنگ و کراتین زنانه", gender: "WOMEN", icon: "sparkles", sortOrder: 2 } }));
  const catWomenNail =
    (await db.serviceCategory.findFirst({ where: { name: "ناخن، مژه و میکاپ زنانه" } })) ??
    (await db.serviceCategory.create({ data: { name: "ناخن، مژه و میکاپ زنانه", gender: "WOMEN", icon: "palette", sortOrder: 3 } }));

  // 6. Generate Cover Images for Salons
  const coverBarbod = await ensureSampleImage({
    filename: "salon-barbod-cover.webp",
    alt: "آرایشگاه مردانه باربد مشهد",
    bg1: "#18181b",
    bg2: "#27272a",
    accent: "#f2c230",
    label: "BARBOD BARBERSHOP",
    sublabel: "Sajjad Blvd · Mashhad",
  });
  const coverArtin = await ensureSampleImage({
    filename: "salon-artin-cover.webp",
    alt: "پیرایشگاه تخصصی آرتین مشهد",
    bg1: "#0f172a",
    bg2: "#1e293b",
    accent: "#38bdf8",
    label: "ARTIN GROOMING",
    sublabel: "Vakilabad Blvd · Mashhad",
  });
  const coverMahoor = await ensureSampleImage({
    filename: "salon-mahoor-cover.webp",
    alt: "سالن زیبایی ماهور مشهد",
    bg1: "#3b0764",
    bg2: "#581c87",
    accent: "#f472b6",
    label: "MAHOOR BEAUTY",
    sublabel: "Hashemiyeh Blvd · Mashhad",
  });
  const coverNiloofar = await ensureSampleImage({
    filename: "salon-niloofar-cover.webp",
    alt: "سالن زیبایی نیلوفر مشهد",
    bg1: "#4c0519",
    bg2: "#881337",
    accent: "#fda4af",
    label: "NILOOFAR SALON",
    sublabel: "Ahmadabad · Mashhad",
  });

  // 7. Seed 4 Realistic Mashhad Salons (2 Men + 2 Women) with Owners, Sub-Stylists, Commissions, Services & Schedules
  const salonsSeed = [
    {
      slug: "barbod-mashhad",
      name: "آرایشگاه مردانه باربد",
      gender: "MEN" as const,
      neighborhood: "بلوار سجاد",
      address: "مشهد، بلوار سجاد، نبش حامد جنوبی، پلاک ۲۴",
      phone: "05137612233",
      description: "پیرایشگاه تخصصی مردانه باربد در بلوار سجاد مشهد با لاین‌های مجزای کوتاهی فید، گریم داماد و پاکسازی پوست با جدیدترین متدها.",
      coverUploadId: coverBarbod.id,
      defaultStylistCommissionPercent: 30,
      owner: { name: "باربد رضایی", phone: "09151000001" },
      planSlug: "monthly-pro",
      services: [
        { slug: "barbod-fade-cut", name: "کوتاهی ژورنالی و فید تخصصی", priceRials: 3_800_000n, durationMin: 45, categoryId: catMen.id, icon: "scissors", isFeatured: true },
        { slug: "barbod-groom-vip", name: "پکیج گریم داماد VIP باربد", priceRials: 28_000_000n, durationMin: 120, categoryId: catMen.id, icon: "award", isFeatured: true },
        { slug: "barbod-facial", name: "فیشیال و پاکسازی عمقی پوست آقایان", priceRials: 6_500_000n, durationMin: 60, categoryId: catMen.id, icon: "leaf", isFeatured: false },
      ],
      stylists: [
        { name: "مهدی کریمی", phone: "09151000011", lineTitle: "لاین کوتاهی و فید", commissionPercent: 30, bio: "۷ سال سابقه تخصصی کوتاهی ژورنالی، فید و استایل مو در مشهد" },
        { name: "محمد حسینی", phone: "09151000012", lineTitle: "لاین گریم داماد", commissionPercent: 25, bio: "گریمور تخصصی داماد با متدهای طبیعی و ماندگار" },
        { name: "حسین محمدی", phone: "09151000013", lineTitle: "لاین فیشیال و پوست", commissionPercent: 35, bio: "متخصص پاکسازی پوست، آبرسانی و فیشیال آقایان" },
      ],
    },
    {
      slug: "artin-vakilabad",
      name: "پیرایشگاه تخصصی آرتین",
      gender: "MEN" as const,
      neighborhood: "بلوار وکیل‌آباد",
      address: "مشهد، بلوار وکیل‌آباد، بین هفت‌تیر و هنرستان، برج آرتین",
      phone: "05138924455",
      description: "سالن مدرن پیرایش و مراقبت موی آقایان در بلوار وکیل‌آباد مشهد با فضای آرام، نوبت‌دهی دقیق و کادری مجرب.",
      coverUploadId: coverArtin.id,
      defaultStylistCommissionPercent: 30,
      owner: { name: "آرتین صادقی", phone: "09152000001" },
      planSlug: "yearly-vip",
      services: [
        { slug: "artin-hair-beard", name: "اصلاح مو و طراحی ریش کلاسیک", priceRials: 3_500_000n, durationMin: 45, categoryId: catMen.id, icon: "scissors", isFeatured: true },
        { slug: "artin-keratin-men", name: "کراتین و صافی احیاکننده موی آقایان", priceRials: 14_000_000n, durationMin: 90, categoryId: catMen.id, icon: "waves", isFeatured: false },
      ],
      stylists: [
        { name: "امیررضا نوری", phone: "09152000011", lineTitle: "لاین استایل مو و ریش", commissionPercent: 30, bio: "متخصص طراحی ریش، فید و مدل‌های مدرن مردانه" },
        { name: "سینا جعفری", phone: "09152000012", lineTitle: "لاین کراتین و احیا", commissionPercent: 25, bio: "متخصص احیا، پروتئین‌تراپی و کراتین موی آقایان" },
      ],
    },
    {
      slug: "mahoor-beauty-mashhad",
      name: "سالن زیبایی ماهور",
      gender: "WOMEN" as const,
      neighborhood: "بلوار هاشمیه",
      address: "مشهد، بلوار هاشمیه، هاشمیه ۲۴، پلاک ۱۲، طبقه دوم",
      phone: "05138835566",
      description: "سالن زیبایی لوکس ماهور در بلوار هاشمیه مشهد؛ ارائه کلیه خدمات تخصصی ناخن، رنگ و بالیاژ، میکاپ عروس و مراقبت پوست با لاین‌های مجزا.",
      coverUploadId: coverMahoor.id,
      defaultStylistCommissionPercent: 25,
      owner: { name: "سارا رحیمی", phone: "09153000001" },
      planSlug: "monthly-pro",
      services: [
        { slug: "mahoor-nail-gel", name: "کاشت ناخن ژل و طراحی مینیمال", priceRials: 5_500_000n, durationMin: 90, categoryId: catWomenNail.id, icon: "sparkles", isFeatured: true },
        { slug: "mahoor-balayage", name: "رنگ، لایت و بالیاژ تخصصی مو", priceRials: 24_000_000n, durationMin: 180, categoryId: catWomenHair.id, icon: "paintbrush", isFeatured: true },
        { slug: "mahoor-bridal-makeup", name: "میکاپ و شینیون تخصصی مجلسی و عروس", priceRials: 18_000_000n, durationMin: 120, categoryId: catWomenNail.id, icon: "award", isFeatured: true },
      ],
      stylists: [
        { name: "نگار موسوی", phone: "09153000011", lineTitle: "لاین تخصصی ناخن", commissionPercent: 30, bio: "طراح و مدرس کاشت ژل، لمینت و مانیکور روسی در مشهد" },
        { name: "مهسا اکبری", phone: "09153000012", lineTitle: "لاین رنگ و بالیاژ", commissionPercent: 25, bio: "متخصص رنگ‌های فانتزی، آمبره و بالیاژ بدون آسیب" },
        { name: "زهرا کاظمی", phone: "09153000013", lineTitle: "لاین میکاپ عروس", commissionPercent: 20, bio: "میکاپ آرتیست تخصصی با سبک‌های اروپایی و لایت" },
      ],
    },
    {
      slug: "niloofar-ahmadabad",
      name: "سالن زیبایی نیلوفر مشهد",
      gender: "WOMEN" as const,
      neighborhood: "خیابان احمدآباد",
      address: "مشهد، خیابان احمدآباد، نبش بعثت ۵، ساختمان نیلوفر",
      phone: "05138447788",
      description: "مرکز تخصصی مژه، ابرو و احیای مو نیلوفر در قلب احمدآباد مشهد با مواد اورجینال و مشاوره رایگان پیش از خدمات.",
      coverUploadId: coverNiloofar.id,
      defaultStylistCommissionPercent: 30,
      owner: { name: "نیلوفر شریفی", phone: "09154000001" },
      planSlug: "weekly-starter",
      services: [
        { slug: "niloofar-lash-ext", name: "اکستنشن مژه والیوم و کلاسیک", priceRials: 6_200_000n, durationMin: 90, categoryId: catWomenNail.id, icon: "eye", isFeatured: false },
        { slug: "niloofar-protein-hair", name: "کراتین و پروتئین‌تراپی موی آسیب‌دیده", priceRials: 19_500_000n, durationMin: 150, categoryId: catWomenHair.id, icon: "waves", isFeatured: false },
      ],
      stylists: [
        { name: "فاطمه قاسمی", phone: "09154000011", lineTitle: "لاین مژه و ابرو", commissionPercent: 30, bio: "متخصص اکستنشن مژه، لیفت و لمینت ابرو با ماندگاری بالا" },
        { name: "پریسا نادری", phone: "09154000012", lineTitle: "لاین کراتین و احیا", commissionPercent: 25, bio: "کارشناس احیای مو، بوتاکس و نانوپروتئین مو" },
      ],
    },
  ];

  const createdSalonIds: Record<string, string> = {};
  const createdStylistIds: Record<string, string> = {};

  for (const s of salonsSeed) {
    const owner = await db.user.upsert({
      where: { phone: s.owner.phone },
      create: {
        name: s.owner.name,
        phone: s.owner.phone,
        passwordHash: demoPasswordHash,
        role: "SALON_OWNER",
        status: "ACTIVE",
      },
      update: { name: s.owner.name, role: "SALON_OWNER", status: "ACTIVE" },
    });

    const salon = await db.salon.upsert({
      where: { slug: s.slug },
      create: {
        slug: s.slug,
        name: s.name,
        gender: s.gender,
        status: "ACTIVE",
        city: "مشهد",
        neighborhood: s.neighborhood,
        address: s.address,
        phone: s.phone,
        description: s.description,
        coverUploadId: s.coverUploadId,
        ownerId: owner.id,
        defaultStylistCommissionPercent: s.defaultStylistCommissionPercent,
        isFeatured: true,
      },
      update: {
        name: s.name,
        gender: s.gender,
        status: "ACTIVE",
        neighborhood: s.neighborhood,
        address: s.address,
        phone: s.phone,
        description: s.description,
        coverUploadId: s.coverUploadId,
        isFeatured: true,
      },
    });
    createdSalonIds[s.slug] = salon.id;

    // Active subscription for salon
    const existingSub = await db.salonSubscription.findFirst({ where: { salonId: salon.id, status: "ACTIVE" } });
    if (!existingSub && createdPlans[s.planSlug]) {
      const plan = await db.subscriptionPlan.findUnique({ where: { id: createdPlans[s.planSlug] } });
      if (plan) {
        const now = new Date();
        await db.salonSubscription.create({
          data: {
            salonId: salon.id,
            planId: plan.id,
            status: "ACTIVE",
            priceRials: plan.priceRials,
            startsAt: now,
            endsAt: new Date(now.getTime() + plan.durationDays * 86_400_000),
            paymentNote: "اشتراک نمونه اولیه",
          },
        });
      }
    }

    // Create salon services
    const salonServiceIds: string[] = [];
    for (const srv of s.services) {
      const row = await db.service.upsert({
        where: { slug: srv.slug },
        create: {
          ...srv,
          salonId: salon.id,
          isActive: true,
          isBookable: true,
        },
        update: {
          name: srv.name,
          priceRials: srv.priceRials,
          durationMin: srv.durationMin,
          salonId: salon.id,
          isActive: true,
          isBookable: true,
          isFeatured: srv.isFeatured,
        },
      });
      salonServiceIds.push(row.id);
    }

    // Create sub-stylists under this salon
    for (const st of s.stylists) {
      const stylist = await db.user.upsert({
        where: { phone: st.phone },
        create: {
          name: st.name,
          phone: st.phone,
          passwordHash: demoPasswordHash,
          role: "STYLIST",
          status: "ACTIVE",
          salonId: salon.id,
          lineTitle: st.lineTitle,
        },
        update: {
          name: st.name,
          salonId: salon.id,
          lineTitle: st.lineTitle,
          status: "ACTIVE",
        },
      });
      createdStylistIds[st.phone] = stylist.id;

      await db.stylistCommission.upsert({
        where: { stylistId: stylist.id },
        create: { stylistId: stylist.id, salonCommissionPercent: st.commissionPercent },
        update: { salonCommissionPercent: st.commissionPercent },
      });

      // Assign all services of this salon
      for (const serviceId of salonServiceIds) {
        await db.stylistService.upsert({
          where: { stylistId_serviceId: { stylistId: stylist.id, serviceId } },
          create: { stylistId: stylist.id, serviceId },
          update: {},
        });
      }

      // Weekly working hours (Sat–Thu 10:00–20:00) if not already set
      const whCount = await db.stylistWorkingHours.count({ where: { stylistId: stylist.id } });
      if (whCount === 0) {
        await db.stylistWorkingHours.createMany({
          data: [0, 1, 2, 3, 4, 5].map((weekday) => ({
            stylistId: stylist.id,
            weekday,
            startMin: 10 * 60,
            endMin: 20 * 60,
          })),
        });
      }

      // Published TeamMember
      await db.teamMember.upsert({
        where: { userId: stylist.id },
        create: {
          displayName: st.name,
          title: `${st.lineTitle} — ${salon.name}`,
          bio: st.bio,
          specialties: [st.lineTitle, salon.name],
          userId: stylist.id,
          salonId: salon.id,
          isPublished: true,
        },
        update: {
          displayName: st.name,
          title: `${st.lineTitle} — ${salon.name}`,
          bio: st.bio,
          salonId: salon.id,
          isPublished: true,
        },
      });
    }
  }

  // 8. Sample Before/After Portfolio Entries (4 published samples)
  const portfolioSamples = [
    {
      key: "pf-fade-barbod",
      serviceName: "کوتاهی فید و استایل ژورنالی",
      salonSlug: "barbod-mashhad",
      stylistPhone: "09151000011",
      gender: "MEN" as const,
      categoryId: catMen.id,
      description: "اجرای فید تمیز و فرم‌دهی طبیعی مو در آرایشگاه مردانه باربد (بلوار سجاد مشهد).",
      beforeLabel: "BEFORE · FADE",
      afterLabel: "AFTER · FADE",
      bg1: "#1c1917",
      bg2: "#292524",
      accent: "#f2c230",
    },
    {
      key: "pf-balayage-mahoor",
      serviceName: "بالیاژ روسی و رنگ بدون دکلره شدید",
      salonSlug: "mahoor-beauty-mashhad",
      stylistPhone: "09153000012",
      gender: "WOMEN" as const,
      categoryId: catWomenHair.id,
      description: "تغییر رنگ و بالیاژ گرم با حفظ سلامت کامل ساقه مو در سالن زیبایی ماهور (هاشمیه مشهد).",
      beforeLabel: "BEFORE · BALAYAGE",
      afterLabel: "AFTER · BALAYAGE",
      bg1: "#3b0764",
      bg2: "#701a75",
      accent: "#f472b6",
    },
    {
      key: "pf-nail-mahoor",
      serviceName: "کاشت ژل و دیزاین فرنچ مینیمال",
      salonSlug: "mahoor-beauty-mashhad",
      stylistPhone: "09153000011",
      gender: "WOMEN" as const,
      categoryId: catWomenNail.id,
      description: "مانیکور روسی و کاشت ظریف ژل در لاین ناخن سالن ماهور مشهد.",
      beforeLabel: "BEFORE · NAIL",
      afterLabel: "AFTER · NAIL",
      bg1: "#4c0519",
      bg2: "#9f1239",
      accent: "#fda4af",
    },
    {
      key: "pf-keratin-artin",
      serviceName: "احیا و کراتین صافی موی آقایان",
      salonSlug: "artin-vakilabad",
      stylistPhone: "09152000012",
      gender: "MEN" as const,
      categoryId: catMen.id,
      description: "صافی و رفع وز مو با مواد برزیلی بدون فرمالدهید در پیرایشگاه آرتین (وکیل‌آباد مشهد).",
      beforeLabel: "BEFORE · KERATIN",
      afterLabel: "AFTER · KERATIN",
      bg1: "#0f172a",
      bg2: "#1e3a8a",
      accent: "#38bdf8",
    },
  ];

  for (const pf of portfolioSamples) {
    const exists = await db.portfolioEntry.findFirst({ where: { serviceName: pf.serviceName, salonId: createdSalonIds[pf.salonSlug] } });
    if (exists) continue;
    const beforeUp = await ensureSampleImage({
      filename: `${pf.key}-before.webp`,
      alt: `قبل - ${pf.serviceName}`,
      bg1: "#27272a",
      bg2: "#18181b",
      accent: "#a1a1aa",
      label: pf.beforeLabel,
      sublabel: "Mashhad Salon Portfolio",
    });
    const afterUp = await ensureSampleImage({
      filename: `${pf.key}-after.webp`,
      alt: `بعد - ${pf.serviceName}`,
      bg1: pf.bg1,
      bg2: pf.bg2,
      accent: pf.accent,
      label: pf.afterLabel,
      sublabel: "Mashhad Salon Portfolio",
    });
    await db.portfolioEntry.create({
      data: {
        source: "MANUAL",
        serviceName: pf.serviceName,
        categoryId: pf.categoryId,
        salonId: createdSalonIds[pf.salonSlug],
        stylistId: createdStylistIds[pf.stylistPhone],
        gender: pf.gender,
        completedAt: new Date(),
        description: pf.description,
        status: "PUBLISHED",
        publishedAt: new Date(),
        beforeUploadId: beforeUp.id,
        afterUploadId: afterUp.id,
        publicBeforeId: beforeUp.id,
        publicAfterId: afterUp.id,
        manualDeclaration: "نمونه‌کار نمونه منتشرشده با رضایت مشتری",
      },
    });
  }

  // 9. Sample Blog Categories & 4 Rich Persian Articles
  const blogCatBeauty = await db.blogCategory.upsert({
    where: { slug: "beauty-guide" },
    create: { name: "راهنمای زیبایی و مراقبت", slug: "beauty-guide", sortOrder: 1 },
    update: {},
  });
  const blogCatSalon = await db.blogCategory.upsert({
    where: { slug: "mashhad-salons" },
    create: { name: "آرایشگاه‌های مشهد", slug: "mashhad-salons", sortOrder: 2 },
    update: {},
  });

  const blogArticles = [
    {
      slug: "best-haircut-guide-mashhad",
      title: "راهنمای انتخاب بهترین مدل کوتاهی و فید متناسب با فرم صورت آقایان",
      excerpt: "چگونه پیش از رزرو نوبت در آرایشگاه مردانه، مدل موی مناسب فرم صورت خود را انتخاب کنید و بهترین نتیجه را بگیرید؟",
      categoryId: blogCatBeauty.id,
      img: { filename: "blog-men-fade.webp", bg1: "#18181b", bg2: "#27272a", accent: "#f2c230", label: "MENS STYLE GUIDE", sublabel: "Rich Style Mashhad" },
      body: `انتخاب مدل موی مناسب تأثیر مستقیمی بر جذابیت چهره و اعتمادبه‌نفس دارد. پیش از آنکه نوبت خود را در یکی از آرایشگاه‌های مردانه مشهد رزرو کنید، شناخت فرم صورت (بیضی، گرد، مربعی یا کشیده) اولین قدم است.\n\n## ۱. صورت‌های مربعی و زاویه‌دار\nمدل‌های **فید متوسط (Mid Fade)** و کوتاهی کلاسیک با حجم متعادل در قسمت بالا بهترین هماهنگی را با فک زاویه‌دار ایجاد می‌کنند.\n\n## ۲. صورت‌های گرد\nاگر فرم صورت شما گرد است، مدل‌هایی با کناره‌های کوتاه‌تر (High Fade) و ارتفاع بیشتر در بالای سر باعث کشیده‌تر دیده شدن چهره می‌شوند.\n\n## ۳. مشاوره قبل از اصلاح\nدر پلتفرم ریچ استایل مشهد می‌توانید نمونه‌کارهای قبل و بعد هر آرایشگر را ببینید و با خیال راحت وقت آنلاین رزرو کنید.`,
    },
    {
      slug: "nail-care-trends-2026",
      title: "ترندهای جدید کاشت ناخن و مراقبت‌های ضروری پس از مانیکور روسی",
      excerpt: "آشنایی با سبک‌های مینیمال، لمینت طبیعی ناخن و نکاتی که ماندگاری کاشت شما را دو برابر می‌کند.",
      categoryId: blogCatBeauty.id,
      img: { filename: "blog-nail-trends.webp", bg1: "#4c0519", bg2: "#831843", accent: "#fda4af", label: "NAIL ART TRENDS", sublabel: "Rich Style Mashhad" },
      body: `امروزه در بهترین سالن‌های زیبایی مشهد، استقبال از **طراحی‌های مینیمال، فرنچ ظریف و لمینت نچرال** بیش از هر زمان دیگری است.\n\n## نکات طلایی برای ماندگاری بیشتر\n- در ۲۴ ساعت اول پس از کاشت ژل، از قرار گرفتن طولانی در آب داغ پرهیز کنید.\n- استفاده روزانه از روغن کوتیکول باعث حفظ لطافت اطراف ناخن می‌شود.\n- برای ترمیم به‌موقع (هر ۳ تا ۴ هفته)، می‌توانید مستقیماً از پنل سالن دلخواهتان در مشهد نوبت آنلاین رزرو کنید.`,
    },
    {
      slug: "keratin-vs-protein-hair",
      title: "تفاوت کراتین، بوتاکس و پروتئین‌تراپی مو؛ کدام برای موی شما مناسب‌تر است؟",
      excerpt: "اگر بین صافی کامل و احیای موهای آسیب‌دیده تردید دارید، این مقایسه کوتاه راهنمای کامل شماست.",
      categoryId: blogCatBeauty.id,
      img: { filename: "blog-keratin.webp", bg1: "#3b0764", bg2: "#4c1d95", accent: "#c084fc", label: "HAIR CARE GUIDE", sublabel: "Rich Style Mashhad" },
      body: `بسیاری از مراجعه‌کنندگان به سالن‌های زیبایی مشهد پیش از رزرو لاین احیا می‌پرسند که **کراتین** بهتر است یا **پروتئین‌تراپی**؟\n\n## کراتین مو\nهدف اصلی کراتین، **صافی بالا (۸۰ تا ۱۰۰ درصد)** همراه با رفع وز است. برای موهای فر، ضخیم و سالم گزینه‌ای عالی محسوب می‌شود.\n\n## پروتئین‌تراپی و بوتاکس مو\nتمرکز این روش‌ها بر **احیا، آبرسانی و بازسازی ساقه موهای دکلره‌شده و آسیب‌دیده** است و صافی ملایم‌تری (حدود ۵۰ تا ۷۰ درصد) دارد.\n\nدر صفحات اختصاصی سالن‌ها می‌توانید متخصصین لاین احیا را ببینید و مشاوره بگیرید.`,
    },
    {
      slug: "how-to-manage-salon-lines-mashhad",
      title: "چگونه سالن زیبایی و لاین‌های اجاره‌ای خود را در مشهد هوشمند مدیریت کنیم؟",
      excerpt: "معرفی امکانات پنل مدیریت سالن، تعریف آرایشگران زیرمجموعه و محاسبه شفاف درصد همکاری در ریچ استایل مشهد.",
      categoryId: blogCatSalon.id,
      img: { filename: "blog-salon-biz.webp", bg1: "#0f172a", bg2: "#1e293b", accent: "#f2c230", label: "SALON MANAGEMENT", sublabel: "Mashhad Platform" },
      body: `مدیریت یک آرایشگاه یا سالن زیبایی با چندین لاین مجزا (ناخن، رنگ، کوتاهی، مژه، گریم) بدون سیستم نوبت‌دهی و حسابداری دقیق بسیار زمان‌بر است.\n\n## مزایای عضویت در پلتفرم ریچ استایل مشهد\n- **پنل مجزا برای هر آرایشگر زیرمجموعه:** هر فرد برنامه کاری و نوبت‌های خود را مدیریت می‌کند.\n- **تعیین درصد اختصاصی:** مدیر سالن می‌تواند برای هر لاین یا آرایشگر درصد سهم متفاوت تعریف کند.\n- **جذب مشتری جدید از سراسر مشهد:** نمایش سالن شما در جستجوی محله‌ها (سجاد، وکیل‌آباد، هاشمیه، احمدآباد و ...).`,
    },
  ];

  for (const post of blogArticles) {
    const img = await ensureSampleImage({
      ...post.img,
      alt: post.title,
    });
    await db.blogPost.upsert({
      where: { slug: post.slug },
      create: {
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        categoryId: post.categoryId,
        featuredImageId: img.id,
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
      update: {
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        featuredImageId: img.id,
        status: "PUBLISHED",
      },
    });
  }

  // 10. Sample Shop Products
  const prodCat =
    (await db.productCategory.findFirst({ where: { name: "محصولات مراقبت مو و پوست" } })) ??
    (await db.productCategory.create({ data: { name: "محصولات مراقبت مو و پوست", sortOrder: 1 } }));

  const productsSeed = [
    { slug: "sulfate-free-shampoo", name: "شامپو بدون سولفات تخصصی بعد از کراتین", priceRials: 6_800_000n, stock: 25, description: "مناسب موهای کراتین، پروتئین و رنگ‌شده با عصاره آرگان" },
    { slug: "argan-hair-serum", name: "سرم دو فاز روغن آرگان مراکشی", priceRials: 5_400_000n, stock: 30, description: "درخشان‌کننده، ضد وز و محافظ حرارتی پیش از سشوار" },
    { slug: "matte-clay-wax", name: "واکس مو مات حرفه‌ای آقایان", priceRials: 4_200_000n, stock: 40, description: "حالت‌دهنده قوی با ظاهر کاملاً طبیعی و بدون چربی" },
    { slug: "vitamin-c-facial-serum", name: "سرم ویتامین C روشن‌کننده پوست", priceRials: 7_900_000n, stock: 20, description: "آبرسان و شفاف‌کننده پوست مناسب روتین روزانه" },
  ];

  for (const pr of productsSeed) {
    await db.product.upsert({
      where: { slug: pr.slug },
      create: { ...pr, categoryId: prodCat.id, isActive: true },
      update: { name: pr.name, priceRials: pr.priceRials, description: pr.description, isActive: true },
    });
  }

  console.log("Mashhad Marketplace seed completed successfully!");
  console.log("Demo Salon Owner accounts (Password: Salon1234!):");
  console.log("  - آرایشگاه مردانه باربد: 09151000001");
  console.log("  - پیرایشگاه تخصصی آرتین: 09152000001");
  console.log("  - سالن زیبایی ماهور (زنانه): 09153000001");
  console.log("  - سالن زیبایی نیلوفر (زنانه): 09154000001");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
