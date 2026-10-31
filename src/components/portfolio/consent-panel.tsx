import { activeConsent, CONSENT_SCOPE_LABELS, currentConsentText } from "@/lib/portfolio/service";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { ConsentForm } from "./consent-forms";

/** On the customer's own booking page: publication consent (separate from consent to the service). */
export async function ConsentPanel({ bookingId }: { bookingId: string }) {
  const [c, text, entry] = await Promise.all([activeConsent(bookingId), currentConsentText(), db.portfolioEntry.findUnique({ where: { bookingId }, select: { status: true } })]);
  return (
    <Card className="mt-6 space-y-3">
      <h2 className="font-bold">اجازه استفاده از عکس‌ها</h2>
      <p className="text-sm" data-testid="consent-status">
        وضعیت فعلی: {c ? CONSENT_SCOPE_LABELS[c.scope] : "اجازه‌ای داده نشده است"}
        {entry?.status === "PUBLISHED" && " · در نمونه‌کارهای سایت منتشر شده است"}
      </p>
      <ConsentForm bookingId={bookingId} current={c?.scope ?? null} allowFace={c?.allowFaceVisible ?? false} text={text.body} />
    </Card>
  );
}
