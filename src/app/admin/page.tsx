import type { Metadata } from "next";
import Link from "next/link";
import { ListTree, Settings } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "پنل مدیریت", robots: { index: false } };

const SECTIONS = [
  { href: "/admin/settings", icon: Settings, title: "تنظیمات سایت", text: "نام مجموعه، تماس، آدرس، ساعات کاری، شبکه‌های اجتماعی، متن فوتر و سئو." },
  { href: "/admin/menus", icon: ListTree, title: "منوها", text: "لینک‌های منوی بالای سایت و فوتر: افزودن، ویرایش، ترتیب و فعال/غیرفعال." },
];

export default async function AdminPage() {
  const { user, forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin");
  if (forbidden) return <Forbidden />;
  return (
    <>
      <AdminPageHeader title="پنل مدیریت" description={`خوش آمدید، ${user.name}`} />
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="group">
            <Card className="h-full transition-colors group-hover:border-accent">
              <Icon className="h-6 w-6 text-accent-text" aria-hidden />
              <h2 className="mt-3 font-bold">{title}</h2>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
