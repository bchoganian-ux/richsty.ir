import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { getSalonOwnerDashboard } from "@/lib/salons/queries";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { SalonStylistsManager } from "./stylists-client";

export const metadata: Metadata = { title: "مدیریت آرایشگران و درصدها", robots: { index: false } };

export default async function SalonStylistsPage() {
  const { user } = await requireRolePage(["SALON_OWNER"], "/salon/stylists");
  const data = await getSalonOwnerDashboard(user.id);
  if (!data) return <Card>سالن پیدا نشد.</Card>;

  const availableServices = await db.service.findMany({
    where: { isActive: true, OR: [{ salonId: data.salon.id }, { salonId: null }] },
    orderBy: [{ salonId: "desc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  const stylists = data.salon.members.map((m) => ({
    id: m.id,
    name: m.name,
    phone: m.phone,
    lineTitle: m.lineTitle,
    commissionPercent: m.commission?.salonCommissionPercent ?? data.salon.defaultStylistCommissionPercent,
    bookingsCount: m._count.bookingsAsStylist,
    services: m.stylistServices.map((ss) => ss.service.name),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">آرایشگران زیرمجموعه و درصدها</h1>
        <p className="mt-1 text-sm text-muted">
          مدیریت لاین‌ها و پرسنل سالن <strong>{data.salon.name}</strong> و تعیین درصد سهم سالن برای هر فرد
        </p>
      </div>
      <SalonStylistsManager
        stylists={stylists}
        services={availableServices}
        defaultCommission={data.salon.defaultStylistCommissionPercent}
      />
    </div>
  );
}
