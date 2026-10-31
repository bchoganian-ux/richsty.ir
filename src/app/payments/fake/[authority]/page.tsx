import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getGateway } from "@/lib/payments/gateway";
import { fakeGatewayAction } from "@/lib/payments/actions";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "درگاه آزمایشی", robots: { index: false } };

/** Stand-in for a provider's payment page. Exists only when the FAKE provider is active (dev/test). */
export default async function FakeGatewayPage({ params }: { params: Promise<{ authority: string }> }) {
  if (getGateway()?.name !== "fake") notFound();
  const { authority } = await params;
  const p = await db.fakeGatewayPayment.findUnique({ where: { authority: authority.slice(0, 128) } });
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-4 text-center" data-testid="fake-gateway">
        <h1 className="text-xl font-bold">درگاه پرداخت آزمایشی</h1>
        <p className="text-sm text-muted">این صفحه فقط در محیط توسعه و تست وجود دارد. پولی جابه‌جا نمی‌شود.</p>
        <p className="text-2xl font-black">{formatMoney(p.amountRials, "RIAL")}</p>
        <div className="flex justify-center gap-3">
          <form action={fakeGatewayAction}>
            <input type="hidden" name="authority" value={p.authority} />
            <input type="hidden" name="outcome" value="pay" />
            <Button type="submit">پرداخت موفق</Button>
          </form>
          <form action={fakeGatewayAction}>
            <input type="hidden" name="authority" value={p.authority} />
            <input type="hidden" name="outcome" value="cancel" />
            <Button type="submit" variant="secondary">
              انصراف
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
