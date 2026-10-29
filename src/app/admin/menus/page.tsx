import type { Metadata } from "next";
import { ArrowDown, ArrowUp } from "lucide-react";
import { requireRolePage } from "@/lib/auth/guard";
import { listMenuItemsForAdmin } from "@/lib/cms/queries";
import { moveMenuItemAction } from "@/lib/cms/actions";
import { MENU_LOCATION_LABELS, MENU_LOCATIONS } from "@/lib/cms/schema";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { DeleteMenuItemButton, MenuItemForm } from "./menu-item-form";

export const metadata: Metadata = { title: "منوها", robots: { index: false } };

function MoveButton({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  const Icon = direction === "up" ? ArrowUp : ArrowDown;
  const label = direction === "up" ? "انتقال به بالا" : "انتقال به پایین";
  return (
    <form action={moveMenuItemAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button type="submit" disabled={disabled} aria-label={label} title={label} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40">
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}

export default async function MenusPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/menus");
  if (forbidden) return <Forbidden />;
  const items = await listMenuItemsForAdmin();
  return (
    <>
      <AdminPageHeader title="منوها" description="آدرس لینک باید مسیر داخلی (مثل /about) یا لینک کامل https:// باشد." />
      <div className="space-y-8">
        {MENU_LOCATIONS.map((location) => {
          const list = items.filter((i) => i.location === location);
          return (
            <section key={location} aria-labelledby={`menu-${location}`} data-testid={`menu-section-${location}`}>
              <h2 id={`menu-${location}`} className="mb-3 text-lg font-bold">
                {MENU_LOCATION_LABELS[location]}
              </h2>
              <Card className="space-y-3 p-4">
                {list.length === 0 && <p className="text-sm text-muted">هنوز لینکی ندارد.</p>}
                {list.map((item, idx) => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 lg:flex-row lg:items-start" data-testid="menu-item-row">
                    <div className="flex gap-2 lg:flex-col">
                      <MoveButton id={item.id} direction="up" disabled={idx === 0} />
                      <MoveButton id={item.id} direction="down" disabled={idx === list.length - 1} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <MenuItemForm item={item} />
                    </div>
                    <DeleteMenuItemButton id={item.id} label={item.label} />
                  </div>
                ))}
              </Card>
              <details className="mt-3 rounded-2xl border border-dashed border-border p-4">
                <summary className="cursor-pointer text-sm font-medium text-accent-text">افزودن لینک به {MENU_LOCATION_LABELS[location]}</summary>
                <div className="mt-4">
                  <MenuItemForm location={location} />
                </div>
              </details>
            </section>
          );
        })}
      </div>
    </>
  );
}
