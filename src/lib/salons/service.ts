import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import {
  makeSlug,
  PLAN_INTERVAL_DAYS,
  type registerSalonSchema,
  type updateSalonProfileSchema,
  type createSalonStylistSchema,
  type updateStylistCommissionSchema,
  type createSalonServiceSchema,
  type monetizationSettingsSchema,
  type subscriptionPlanSchema,
} from "./schema";
import type { z } from "zod";
import type { SalonStatus } from "@/generated/prisma/enums";

export class SalonError extends Error {}

function randomTempPassword() {
  return randomBytes(6).toString("base64url");
}

async function uniqueSalonSlug(base: string) {
  let slug = makeSlug(base, "salon");
  let i = 1;
  while (await db.salon.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${makeSlug(base, "salon").slice(0, 50)}-${++i}`;
  }
  return slug;
}

async function uniqueServiceSlug(base: string) {
  let slug = makeSlug(base, "srv");
  let i = 1;
  while (await db.service.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${makeSlug(base, "srv").slice(0, 50)}-${++i}`;
  }
  return slug;
}

/** Public registration of a new Mashhad salon + SALON_OWNER account in one transaction. */
export async function registerSalonWithOwner(input: z.infer<typeof registerSalonSchema>, ip?: string | null) {
  const existing = await db.user.findUnique({ where: { phone: input.ownerPhone }, select: { id: true } });
  if (existing) throw new SalonError("این شماره موبایل قبلاً در سایت ثبت‌نام کرده است.");

  const passwordHash = await hashPassword(input.password);
  const slug = await uniqueSalonSlug(input.salonName);

  const created = await db.$transaction(async (tx) => {
    const owner = await tx.user.create({
      data: {
        name: input.ownerName,
        phone: input.ownerPhone,
        passwordHash,
        role: "SALON_OWNER",
        status: "ACTIVE",
      },
    });
    const salon = await tx.salon.create({
      data: {
        name: input.salonName,
        slug,
        gender: input.gender,
        status: "ACTIVE",
        city: "مشهد",
        neighborhood: input.neighborhood,
        address: input.address,
        phone: input.salonPhone || input.ownerPhone,
        description: input.description || null,
        ownerId: owner.id,
        defaultStylistCommissionPercent: 30,
      },
    });
    return { owner, salon };
  });

  await audit({
    action: "salon.registered",
    actorId: created.owner.id,
    targetType: "Salon",
    targetId: created.salon.id,
    ip,
    meta: { name: created.salon.name, gender: created.salon.gender, neighborhood: created.salon.neighborhood },
  });

  return created;
}

/** Salon owner updates their own salon profile. */
export async function updateSalonProfile(ownerId: string, input: z.infer<typeof updateSalonProfileSchema>, ip?: string | null) {
  const salon = await db.salon.findUnique({ where: { ownerId } });
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");

  const updated = await db.salon.update({
    where: { id: salon.id },
    data: {
      name: input.name,
      gender: input.gender,
      neighborhood: input.neighborhood,
      address: input.address || null,
      phone: input.phone || null,
      description: input.description || null,
      defaultStylistCommissionPercent: input.defaultStylistCommissionPercent,
    },
  });

  await audit({
    action: "salon.updated",
    actorId: ownerId,
    targetType: "Salon",
    targetId: salon.id,
    ip,
    meta: { name: updated.name, gender: updated.gender, defaultStylistCommissionPercent: updated.defaultStylistCommissionPercent },
  });

  return updated;
}

/**
 * Salon owner creates a sub-stylist / line-renter account under their salon,
 * sets their individual salon commission %, assigns services, sets default working hours,
 * and publishes a TeamMember profile. Returns the one-time temp password.
 */
export async function createSalonStylist(ownerId: string, input: z.infer<typeof createSalonStylistSchema>, ip?: string | null) {
  const salon = await db.salon.findUnique({
    where: { ownerId },
    include: {
      subscriptions: {
        where: { status: "ACTIVE", endsAt: { gt: new Date() } },
        orderBy: { endsAt: "desc" },
        take: 1,
        include: { plan: true },
      },
      _count: { select: { members: { where: { deletedAt: null, role: "STYLIST" } } } },
    },
  });
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");

  // Enforce plan maxStylists if subscriptions are enabled and an active plan has a limit
  const finance = await db.financeSetting.findUnique({ where: { id: "finance" } });
  const activeSub = salon.subscriptions[0];
  if (finance?.enableSubscriptions && activeSub?.plan.maxStylists != null && salon._count.members >= activeSub.plan.maxStylists) {
    throw new SalonError(`سقف تعداد آرایشگران پلن فعلی شما (${activeSub.plan.maxStylists} نفر) تکمیل شده است. برای افزودن بیشتر، پلن خود را ارتقا دهید.`);
  }

  const existing = await db.user.findUnique({ where: { phone: input.phone }, select: { id: true } });
  if (existing) throw new SalonError("این شماره موبایل قبلاً در سیستم ثبت شده است.");

  const tempPassword = randomTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  const stylist = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        phone: input.phone,
        passwordHash,
        role: "STYLIST",
        status: "ACTIVE",
        mustChangePassword: true,
        salonId: salon.id,
        lineTitle: input.lineTitle,
      },
    });

    await tx.stylistCommission.create({
      data: { stylistId: user.id, salonCommissionPercent: input.commissionPercent },
    });

    // Assign selected services belonging to this salon or global services
    if (input.serviceIds.length > 0) {
      const validServices = await tx.service.findMany({
        where: { id: { in: input.serviceIds }, isActive: true, OR: [{ salonId: salon.id }, { salonId: null }] },
        select: { id: true },
      });
      if (validServices.length > 0) {
        await tx.stylistService.createMany({
          data: validServices.map((s) => ({ stylistId: user.id, serviceId: s.id })),
          skipDuplicates: true,
        });
      }
    }

    // Default working hours: Saturday–Thursday (0..5), 10:00–20:00 Tehran time so slots are immediately bookable
    await tx.stylistWorkingHours.createMany({
      data: [0, 1, 2, 3, 4, 5].map((weekday) => ({
        stylistId: user.id,
        weekday,
        startMin: 10 * 60,
        endMin: 20 * 60,
      })),
    });

    // Published public TeamMember profile linked to this salon
    await tx.teamMember.create({
      data: {
        displayName: input.name,
        title: input.lineTitle,
        bio: input.bio || `متخصص ${input.lineTitle} در ${salon.name}`,
        specialties: [input.lineTitle],
        userId: user.id,
        salonId: salon.id,
        isPublished: true,
      },
    });

    return user;
  });

  await audit({
    action: "salon.stylist_created",
    actorId: ownerId,
    targetType: "User",
    targetId: stylist.id,
    ip,
    meta: { salonId: salon.id, lineTitle: input.lineTitle, commissionPercent: input.commissionPercent },
  });

  return { stylist, tempPassword };
}

/** Salon owner updates a sub-stylist's commission percentage and line title. */
export async function updateSalonStylistCommission(ownerId: string, input: z.infer<typeof updateStylistCommissionSchema>, ip?: string | null) {
  const salon = await db.salon.findUnique({ where: { ownerId }, select: { id: true } });
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");

  const stylist = await db.user.findFirst({
    where: { id: input.stylistId, salonId: salon.id, role: "STYLIST", deletedAt: null },
    select: { id: true },
  });
  if (!stylist) throw new SalonError("این آرایشگر جزو زیرمجموعه سالن شما نیست.");

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: stylist.id }, data: { lineTitle: input.lineTitle } });
    await tx.stylistCommission.upsert({
      where: { stylistId: stylist.id },
      create: { stylistId: stylist.id, salonCommissionPercent: input.commissionPercent },
      update: { salonCommissionPercent: input.commissionPercent },
    });
    await tx.teamMember.updateMany({ where: { userId: stylist.id }, data: { title: input.lineTitle } });
  });

  await audit({
    action: "salon.stylist_commission_updated",
    actorId: ownerId,
    targetType: "User",
    targetId: stylist.id,
    ip,
    meta: { salonId: salon.id, lineTitle: input.lineTitle, commissionPercent: input.commissionPercent },
  });
}

/** Salon owner creates a service for their salon and optionally assigns all salon stylists. */
export async function createSalonService(ownerId: string, input: z.infer<typeof createSalonServiceSchema>, ip?: string | null) {
  const salon = await db.salon.findUnique({
    where: { ownerId },
    include: { members: { where: { role: "STYLIST", status: "ACTIVE", deletedAt: null }, select: { id: true } } },
  });
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");

  const slug = await uniqueServiceSlug(`${salon.slug}-${input.name}`);
  const priceRials = BigInt(input.priceToman) * 10n;

  const service = await db.$transaction(async (tx) => {
    const srv = await tx.service.create({
      data: {
        name: input.name,
        slug,
        salonId: salon.id,
        categoryId: input.categoryId || null,
        priceRials,
        durationMin: input.durationMin,
        description: input.description || null,
        isActive: true,
        isBookable: true,
        icon: salon.gender === "WOMEN" ? "sparkles" : "scissors",
      },
    });
    if (salon.members.length > 0) {
      await tx.stylistService.createMany({
        data: salon.members.map((m) => ({ stylistId: m.id, serviceId: srv.id })),
        skipDuplicates: true,
      });
    }
    return srv;
  });

  await audit({
    action: "salon.service_created",
    actorId: ownerId,
    targetType: "Service",
    targetId: service.id,
    ip,
    meta: { salonId: salon.id, name: service.name, priceRials: priceRials.toString() },
  });

  return service;
}

export async function toggleSalonService(ownerId: string, serviceId: string, ip?: string | null) {
  const salon = await db.salon.findUnique({ where: { ownerId }, select: { id: true } });
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");

  const srv = await db.service.findFirst({ where: { id: serviceId, salonId: salon.id } });
  if (!srv) throw new SalonError("خدمت پیدا نشد.");

  const updated = await db.service.update({ where: { id: srv.id }, data: { isActive: !srv.isActive } });
  await audit({
    action: "salon.service_toggled",
    actorId: ownerId,
    targetType: "Service",
    targetId: srv.id,
    ip,
    meta: { isActive: updated.isActive },
  });
}

/** Salon owner subscribes to an active weekly/monthly/yearly plan. */
export async function subscribeSalonToPlan(ownerId: string, planId: string, ip?: string | null) {
  const [salon, plan, finance] = await Promise.all([
    db.salon.findUnique({ where: { ownerId } }),
    db.subscriptionPlan.findFirst({ where: { id: planId, isActive: true } }),
    db.financeSetting.findUnique({ where: { id: "finance" } }),
  ]);
  if (!salon) throw new SalonError("سالن شما پیدا نشد.");
  if (finance && !finance.enableSubscriptions) throw new SalonError("سیستم اشتراک پلن در حال حاضر توسط مدیریت سایت غیرفعال است.");
  if (!plan) throw new SalonError("پلن انتخاب‌شده فعال نیست.");

  const now = new Date();
  const endsAt = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

  const sub = await db.$transaction(async (tx) => {
    await tx.salonSubscription.updateMany({
      where: { salonId: salon.id, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });
    return tx.salonSubscription.create({
      data: {
        salonId: salon.id,
        planId: plan.id,
        status: "ACTIVE",
        priceRials: plan.priceRials,
        startsAt: now,
        endsAt,
        paymentNote: "فعال‌سازی اشتراک از پنل مدیر سالن",
      },
    });
  });

  await audit({
    action: "salon.subscription_activated",
    actorId: ownerId,
    targetType: "SalonSubscription",
    targetId: sub.id,
    ip,
    meta: { salonId: salon.id, planId: plan.id, interval: plan.interval, priceRials: plan.priceRials.toString() },
  });

  return sub;
}

// ---- Super Admin Controls ----

export async function updateSalonAdmin(
  adminId: string,
  salonId: string,
  data: { status: SalonStatus; isFeatured: boolean; platformCommissionPercent: number | null },
  ip?: string | null,
) {
  const salon = await db.salon.findUnique({ where: { id: salonId } });
  if (!salon) throw new SalonError("سالن پیدا نشد.");

  if (data.platformCommissionPercent !== null && (data.platformCommissionPercent < 0 || data.platformCommissionPercent > 100)) {
    throw new SalonError("درصد کمیسیون باید بین ۰ تا ۱۰۰ باشد.");
  }

  await db.salon.update({
    where: { id: salonId },
    data: {
      status: data.status,
      isFeatured: data.isFeatured,
      platformCommissionPercent: data.platformCommissionPercent,
    },
  });

  await audit({
    action: "admin.salon_updated",
    actorId: adminId,
    targetType: "Salon",
    targetId: salonId,
    ip,
    meta: data,
  });
}

export async function saveMonetizationSettings(adminId: string, input: z.infer<typeof monetizationSettingsSchema>, ip?: string | null) {
  await db.financeSetting.upsert({
    where: { id: "finance" },
    create: {
      id: "finance",
      enableSubscriptions: input.enableSubscriptions,
      enablePlatformCommission: input.enablePlatformCommission,
      platformCommissionPercent: input.platformCommissionPercent,
      salonCommissionPercent: input.salonCommissionPercent,
    },
    update: {
      enableSubscriptions: input.enableSubscriptions,
      enablePlatformCommission: input.enablePlatformCommission,
      platformCommissionPercent: input.platformCommissionPercent,
      salonCommissionPercent: input.salonCommissionPercent,
    },
  });

  await audit({
    action: "admin.monetization_updated",
    actorId: adminId,
    targetType: "FinanceSetting",
    targetId: "finance",
    ip,
    meta: input,
  });
}

export async function upsertSubscriptionPlan(adminId: string, input: z.infer<typeof subscriptionPlanSchema>, ip?: string | null) {
  const durationDays = PLAN_INTERVAL_DAYS[input.interval];
  const priceRials = BigInt(input.priceToman) * 10n;
  const maxStylists = input.maxStylists === "" || input.maxStylists == null ? null : Number(input.maxStylists);
  const features = input.featuresText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (input.id) {
    const plan = await db.subscriptionPlan.update({
      where: { id: input.id },
      data: {
        name: input.name,
        interval: input.interval,
        durationDays,
        priceRials,
        maxStylists,
        description: input.description || null,
        features,
        isActive: input.isActive,
        isFeatured: input.isFeatured,
      },
    });
    await audit({ action: "admin.plan_updated", actorId: adminId, targetType: "SubscriptionPlan", targetId: plan.id, ip });
    return plan;
  }

  let slug = makeSlug(`${input.interval}-${input.name}`, "plan");
  let i = 1;
  while (await db.subscriptionPlan.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${makeSlug(input.interval, "plan")}-${++i}`;
  }

  const plan = await db.subscriptionPlan.create({
    data: {
      name: input.name,
      slug,
      interval: input.interval,
      durationDays,
      priceRials,
      maxStylists,
      description: input.description || null,
      features,
      isActive: input.isActive,
      isFeatured: input.isFeatured,
    },
  });
  await audit({ action: "admin.plan_created", actorId: adminId, targetType: "SubscriptionPlan", targetId: plan.id, ip });
  return plan;
}

export async function toggleSubscriptionPlan(adminId: string, planId: string, ip?: string | null) {
  const plan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) throw new SalonError("پلن پیدا نشد.");
  await db.subscriptionPlan.update({ where: { id: planId }, data: { isActive: !plan.isActive } });
  await audit({ action: "admin.plan_toggled", actorId: adminId, targetType: "SubscriptionPlan", targetId: planId, ip, meta: { isActive: !plan.isActive } });
}
