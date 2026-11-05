import "server-only";
import { db } from "@/lib/db";
import { APPLICATIONS_PAGE_SIZE, type ApplicationStatusName } from "./schema";

export async function listApplications(q: { status?: ApplicationStatusName; page: number }) {
  const where = q.status ? { status: q.status } : {};
  const [total, rows] = await Promise.all([
    db.stylistApplication.count({ where }),
    db.stylistApplication.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * APPLICATIONS_PAGE_SIZE,
      take: APPLICATIONS_PAGE_SIZE,
      select: { id: true, name: true, yearsExperience: true, status: true, createdAt: true, _count: { select: { photos: true } } },
    }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / APPLICATIONS_PAGE_SIZE)) };
}

export async function getApplication(id: string) {
  if (!/^[a-z0-9]{10,40}$/.test(id)) return null;
  return db.stylistApplication.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      specialties: true,
      yearsExperience: true,
      description: true,
      status: true,
      internalNote: true,
      decidedAt: true,
      createdAt: true,
      decidedBy: { select: { name: true } },
      createdUser: { select: { id: true, name: true, teamMember: { select: { isPublished: true } } } },
      photos: { orderBy: { createdAt: "asc" }, select: { id: true } },
    },
  });
}

export const countNewApplications = () => db.stylistApplication.count({ where: { status: "NEW" } });
