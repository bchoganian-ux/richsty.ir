// npm run team:add-stylists — creates the owner's stylists (Word file "ارش آپدیت سایت.docx", 2026-11-05):
// STYLIST account (temporary password, must be changed at first login), public team profile with photo,
// and the services each one offers. Arash Farzadfar is the senior stylist (isSeniorStylist).
// Idempotent: an existing account (same phone) is never recreated and its password is never reset;
// missing profile/photo/services are filled in. Uses the app's own services (validation, upload pipeline, audit),
// so it runs with the react-server condition (see package.json).
// Temporary passwords are written ONLY to the file given with --passwords-out (never to git or the console).
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "../src/lib/db";
import { audit } from "../src/lib/audit";
import { createUser } from "../src/lib/users/service";
import { createTeamMember, updateTeamMember } from "../src/lib/cms/content-service";
import { userCreateSchema } from "../src/lib/users/schema";

type StylistDef = { name: string; phone: string; senior?: boolean; photo: string; title: string; bio: string; specialties: string[]; services: "ALL" | string[] };

export const OWNER_STYLISTS: StylistDef[] = [
  {
    name: "آرش فرزادفر",
    phone: "09000000001",
    senior: true,
    photo: "image1.jpeg",
    title: "آرایشگر ارشد و مدرس",
    bio: "آرش فرزادفر با ۲۷ سال سابقه کار حرفه‌ای در آرایش و پیرایش، دارای مدرک تخصصی پوست و مو و مدرس فنی و حرفه‌ای است. تخصص اصلی او کوتاهی حرفه‌ای مو با متدهای روز دنیاست و در همه خدمات سالن، از مدل‌های کلاسیک تا مراقبت پوست و گریم، همراه شماست.",
    specialties: ["کوتاهی مو با متد روز دنیا", "مدرک تخصصی پوست و مو", "مدرس فنی و حرفه‌ای"],
    services: "ALL",
  },
  {
    name: "حامد محمدی",
    phone: "09000000002",
    photo: "image2.jpeg",
    title: "آرایشگر و گریمور داماد",
    bio: "حامد محمدی دارای مدرک گریم تخصصی داماد است. گریم داماد و گریم ویژه داماد تخصص اصلی اوست و در مدل‌های مو کلاسیک و فشن، رنگ مو، ابرو، فیشیال پوست و ماساژ نیز خدمت می‌کند.",
    specialties: ["گریم تخصصی داماد", "مدل مو کلاسیک و فشن", "رنگ مو"],
    services: ["classic-haircut", "fashion-haircut", "massage", "skin-facial", "skin-facial-special", "eyebrows", "natural-hair-color", "fantasy-hair-color", "groom-makeup", "groom-makeup-special", "hair-botox"], // hair-botox: owner 2026-11-05 «همه»
  },
  {
    name: "اروین احمدی",
    phone: "09000000003",
    photo: "image3.jpeg",
    title: "متخصص بوتاکس مو و فیشیال پوست",
    bio: "اروین احمدی در بوتاکس مو و فیشیال پوست تخصص دارد و در کراتین، رنگ مو، پروتز سر و مدل‌های مو کلاسیک و فشن نیز خدمت می‌کند.",
    specialties: ["بوتاکس مو", "فیشیال پوست", "کراتین"],
    services: ["classic-haircut", "fashion-haircut", "keratin", "natural-hair-color", "scalp-prosthesis", "skin-facial", "skin-facial-special", "hair-botox"],
  },
];

function arg(name: string) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const photoDir = arg("--photos");
  const passwordsOut = arg("--passwords-out");
  if (!photoDir || !passwordsOut) throw new Error("usage: --photos <folder with image1..3.jpeg> --passwords-out <file outside the project>");
  if (path.resolve(passwordsOut).startsWith(path.resolve("."))) throw new Error("--passwords-out must be outside the project folder");
  const admin = await db.user.findFirst({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!admin) throw new Error("no active super admin to record as the actor");
  const actor = { id: admin.id, ip: null };
  const activeServices = await db.service.findMany({ where: { isActive: true }, select: { id: true, slug: true } });
  const bySlug = new Map(activeServices.map((s) => [s.slug, s.id]));
  const passwords: string[] = [];

  for (const s of OWNER_STYLISTS) {
    const input = userCreateSchema.parse({ name: s.name, phone: s.phone, email: "", role: "STYLIST" });
    let user = await db.user.findUnique({ where: { phone: input.phone } });
    if (!user) {
      const r = await createUser(input, actor);
      user = r.user;
      passwords.push(`${s.name}\t${input.phone}\t${r.tempPassword}`);
      console.log(`account created: ${s.name}`);
    } else {
      if (user.role !== "STYLIST") throw new Error(`${input.phone} exists with role ${user.role}; not changed`);
      console.log(`account exists: ${s.name}`);
    }
    if (s.senior && !user.isSeniorStylist) {
      await db.user.update({ where: { id: user.id }, data: { isSeniorStylist: true } });
      await audit({ action: "user.senior_changed", actorId: actor.id, targetType: "User", targetId: user.id, meta: { to: true, source: "scripts/add-owner-stylists.ts" } });
    }

    const buf = await readFile(path.join(photoDir, s.photo));
    const photo = { file: new File([new Uint8Array(buf)], s.photo, { type: "image/jpeg" }), alt: `${s.name} در سالن ریچ استایل` };
    const profile = { displayName: s.name, title: s.title, bio: s.bio, specialties: s.specialties, userId: user.id, isPublished: true };
    const member = await db.teamMember.findUnique({ where: { userId: user.id } });
    if (!member) await createTeamMember(profile, photo, actor);
    else if (!member.photoId) await updateTeamMember(member.id, profile, { photo, removePhoto: false, photoAlt: null }, actor);

    const wanted = s.services === "ALL" ? activeServices.map((x) => x.id) : s.services.map((slug) => bySlug.get(slug) ?? (() => { throw new Error(`service ${slug} not found/active`); })());
    const r = await db.stylistService.createMany({ data: wanted.map((serviceId) => ({ stylistId: user.id, serviceId })), skipDuplicates: true });
    if (r.count) await audit({ action: "catalog.stylists_changed", actorId: actor.id, targetType: "User", targetId: user.id, meta: { added: r.count, source: "scripts/add-owner-stylists.ts" } });
    console.log(`  services: ${wanted.length} (${r.count} newly assigned)`);
  }
  if (passwords.length) {
    await writeFile(passwordsOut, `Rich Style — temporary passwords (change required at first login). Delete this file after handing them out.\n${passwords.join("\n")}\n`, { flag: "wx" });
    console.log(`temporary passwords written to ${passwordsOut}`);
  }
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
  await db.$disconnect();
});
