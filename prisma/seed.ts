// Creates the first Super Administrator from .env values, only if no admin exists yet.
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "../src/generated/prisma/client";

const url = process.env.DATABASE_URL!.replace(/^mysql:\/\//, "mariadb://");
const db = new PrismaClient({ adapter: new PrismaMariaDb(url) });

async function main() {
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

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
