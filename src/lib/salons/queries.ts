import "server-only";
import { db } from "@/lib/db";
import type { SalonGender, SalonStatus } from "@/generated/prisma/enums";

export async function getPublicSalons(filter: { gender?: SalonGender; neighborhood?: string; q?: string; featuredOnly?: boolean; take?: number } = {}) {
  const where: Record<string, unknown> = { status: "ACTIVE" as SalonStatus };
  if (filter.gender) where.gender = filter.gender;
  if (filter.neighborhood) where.neighborhood = filter.neighborhood;
  if (filter.featuredOnly) where.isFeatured = true;
  if (filter.q && filter.q.trim()) {
    const q = filter.q.trim();
    where.OR = [
      { name: { contains: q } },
      { neighborhood: { contains: q } },
      { description: { contains: q } },
    ];
  }
  return db.salon.findMany({
    where,
    take: filter.take,
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    include: {
      owner: { select: { id: true, name: true } },
      coverUpload: { select: { path: true, thumbPath: true, alt: true } },
      logoUpload: { select: { path: true, thumbPath: true, alt: true } },
      _count: {
        select: {
          members: { where: { status: "ACTIVE", deletedAt: null } },
          services: { where: { isActive: true } },
          portfolio: { where: { status: "PUBLISHED" } },
        },
      },
    },
  });
}

export async function getPublicSalonBySlug(slug: string) {
  return db.salon.findFirst({
    where: { slug, status: "ACTIVE" },
    include: {
      owner: { select: { id: true, name: true } },
      coverUpload: { select: { path: true, thumbPath: true, alt: true } },
      logoUpload: { select: { path: true, thumbPath: true, alt: true } },
      members: {
        where: { status: "ACTIVE", deletedAt: null, role: "STYLIST" },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          lineTitle: true,
          teamMember: {
            select: {
              displayName: true,
              title: true,
              bio: true,
              specialties: true,
              photo: { select: { path: true, thumbPath: true, alt: true } },
            },
          },
          stylistServices: {
            where: { service: { isActive: true, isBookable: true } },
            select: { service: { select: { id: true, name: true, slug: true, priceRials: true, durationMin: true } } },
          },
        },
      },
      services: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          category: { select: { id: true, name: true } },
          stylists: { select: { stylistId: true } },
        },
      },
      portfolio: {
        where: { status: "PUBLISHED" },
        orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
        take: 8,
        include: {
          publicBefore: { select: { path: true, thumbPath: true, alt: true } },
          publicAfter: { select: { path: true, thumbPath: true, alt: true } },
          stylist: { select: { name: true } },
        },
      },
    },
  });
}

export async function getMarketplaceStats() {
  const [salons, menSalons, womenSalons, stylists, services, bookings] = await Promise.all([
    db.salon.count({ where: { status: "ACTIVE" } }),
    db.salon.count({ where: { status: "ACTIVE", gender: "MEN" } }),
    db.salon.count({ where: { status: "ACTIVE", gender: "WOMEN" } }),
    db.user.count({ where: { role: "STYLIST", status: "ACTIVE", deletedAt: null } }),
    db.service.count({ where: { isActive: true } }),
    db.booking.count(),
  ]);
  return { salons, menSalons, womenSalons, stylists, services, bookings };
}

export async function getActiveSubscriptionPlans() {
  return db.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { durationDays: "asc" }],
  });
}

export async function getMonetizationSettings() {
  const s = await db.financeSetting.findUnique({ where: { id: "finance" } });
  return {
    enableSubscriptions: s?.enableSubscriptions ?? true,
    enablePlatformCommission: s?.enablePlatformCommission ?? true,
    platformCommissionPercent: s?.platformCommissionPercent ?? 10,
    salonCommissionPercent: s?.salonCommissionPercent ?? null,
    allowStylistWithdrawal: s?.allowStylistWithdrawal ?? false,
    refundPolicyText: s?.refundPolicyText ?? null,
  };
}

export async function getSalonOwnerDashboard(ownerId: string) {
  const salon = await db.salon.findUnique({
    where: { ownerId },
    include: {
      members: {
        where: { deletedAt: null, role: "STYLIST" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
          lineTitle: true,
          createdAt: true,
          commission: { select: { salonCommissionPercent: true } },
          stylistServices: { select: { service: { select: { id: true, name: true } } } },
          _count: { select: { bookingsAsStylist: true } },
        },
      },
      services: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        include: {
          category: { select: { name: true } },
          _count: { select: { stylists: true, bookings: true } },
        },
      },
      subscriptions: {
        orderBy: { endsAt: "desc" },
        take: 5,
        include: { plan: true },
      },
      _count: {
        select: {
          bookings: true,
          members: { where: { deletedAt: null } },
          services: { where: { isActive: true } },
        },
      },
    },
  });
  if (!salon) return null;

  const [recentBookings, monetization, activePlans] = await Promise.all([
    db.booking.findMany({
      where: { OR: [{ salonId: salon.id }, { stylist: { salonId: salon.id } }] },
      orderBy: { startsAt: "desc" },
      take: 25,
      include: {
        customer: { select: { name: true, phone: true } },
        stylist: { select: { name: true, lineTitle: true } },
      },
    }),
    getMonetizationSettings(),
    getActiveSubscriptionPlans(),
  ]);

  const now = new Date();
  const activeSubscription = salon.subscriptions.find((s) => s.status === "ACTIVE" && s.endsAt > now) ?? null;

  return {
    salon,
    recentBookings,
    monetization,
    activePlans,
    activeSubscription,
  };
}

export async function getAdminSalonsList() {
  return db.salon.findMany({
    orderBy: [{ status: "asc" }, { isFeatured: "desc" }, { createdAt: "desc" }],
    include: {
      owner: { select: { id: true, name: true, phone: true } },
      subscriptions: {
        where: { status: "ACTIVE", endsAt: { gt: new Date() } },
        orderBy: { endsAt: "desc" },
        take: 1,
        include: { plan: { select: { name: true, interval: true } } },
      },
      _count: {
        select: {
          members: { where: { deletedAt: null } },
          services: true,
          bookings: true,
        },
      },
    },
  });
}

export async function getAdminMonetizationData() {
  const [settings, plans, recentSubscriptions] = await Promise.all([
    getMonetizationSettings(),
    db.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { durationDays: "asc" }],
      include: { _count: { select: { subscriptions: true } } },
    }),
    db.salonSubscription.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        salon: { select: { id: true, name: true, gender: true } },
        plan: { select: { name: true, interval: true } },
      },
    }),
  ]);
  return { settings, plans, recentSubscriptions };
}
