import type { Metadata } from "next";
import Link from "next/link";
import { requireRolePage } from "@/lib/auth/guard";
import { getCart } from "@/lib/shop/service";
import { getPriceUnit } from "@/lib/catalog/queries";
import { formatMoney } from "@/lib/money";
import { PageShell } from "@/components/content/page-shell";
import { Card } from "@/components/ui/card";
import { CartLineForm, CheckoutForm } from "@/components/shop/shop-forms";

export const metadata: Metadata = { title: "سبد خرید", robots: { index: false } };

export default async function CartPage() {
  const { user, forbidden } = await requireRolePage(["CUSTOMER"], "/cart");
  if (forbidden)
    return (
      <PageShell title="سبد خرید">
        <Card className="text-muted" data-testid="forbidden">خرید از فروشگاه فقط با حساب مشتری ممکن است.</Card>
      </PageShell>
    );
  const [{ lines, subtotalRials }, unit] = await Promise.all([getCart(user.id), getPriceUnit()]);
  const blocked = lines.some((l) => !l.available);
  return (
    <PageShell title="سبد خرید" wide>
      {lines.length === 0 ? (
        <Card className="text-muted" data-testid="cart-empty">
          سبد خرید خالی است.{" "}
          <Link href="/shop" className="text-accent-text underline underline-offset-4">
            رفتن به فروشگاه
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Card className="p-0">
            <ul className="divide-y divide-border" data-testid="cart-lines">
              {lines.map((l) => (
                <li key={l.productId} className="flex flex-wrap items-center gap-3 p-4" data-testid="cart-line">
                  <div className="min-w-0 flex-1">
                    <Link href={`/shop/${l.slug}`} className="font-medium hover:text-accent-text">
                      {l.name}
                    </Link>
                    <p className="text-xs text-muted">{formatMoney(l.unitPriceRials, unit)} برای هر عدد</p>
                    {!l.available && <p className="text-xs text-danger">این تعداد موجود نیست؛ تعداد را کم یا حذف کنید (۰).</p>}
                  </div>
                  <CartLineForm productId={l.productId} quantity={l.quantity} name={l.name} />
                  <span className="w-32 text-end text-sm">{formatMoney(l.lineTotalRials, unit)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-border p-4 font-bold">
              <span>جمع</span>
              <span data-testid="cart-total">{formatMoney(subtotalRials, unit)}</span>
            </p>
          </Card>
          <Card>
            <h2 className="mb-4 font-bold">تکمیل سفارش</h2>
            {blocked ? <p className="text-sm text-danger">ابتدا موارد ناموجود را اصلاح کنید.</p> : <CheckoutForm phone={user.phone} />}
          </Card>
        </div>
      )}
    </PageShell>
  );
}
