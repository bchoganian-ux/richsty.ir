import { requireRolePage } from "@/lib/auth/guard";
import { getPendingEnrollment, remainingRecoveryCodes } from "@/lib/auth/two-factor";
import { CryptoConfigError } from "@/lib/auth/crypto";
import { startTwoFactorAction } from "@/lib/users/actions";
import { toPersianDigits } from "@/lib/format";
import { securityMetadata, SecurityPage } from "@/components/account/account-pages";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmTwoFactorForm, DisableTwoFactorForm } from "./two-factor-forms";

export const metadata = securityMetadata;

async function TwoFactorCard() {
  const { user } = await requireRolePage(["SUPER_ADMIN"], "/admin/security");
  let pending: Awaited<ReturnType<typeof getPendingEnrollment>> = null;
  let configError = false;
  try {
    pending = user.twoFactorEnabled ? null : await getPendingEnrollment(user.id);
  } catch (e) {
    if (!(e instanceof CryptoConfigError)) throw e;
    configError = true;
  }
  return (
    <Card className="max-w-xl space-y-4" data-testid="twofa-card">
      <h2 className="font-bold">ورود دومرحله‌ای (کد یک‌بارمصرف)</h2>
      {configError ? (
        <Alert>کلید رمزنگاری (TOTP_ENCRYPTION_KEY) روی سرور تنظیم نشده است؛ فعال‌سازی ممکن نیست.</Alert>
      ) : user.twoFactorEnabled ? (
        <>
          <p className="text-sm" data-testid="twofa-status">
            فعال است. کدهای بازیابی استفاده‌نشده: {toPersianDigits(String(await remainingRecoveryCodes(user.id)))}
          </p>
          <DisableTwoFactorForm />
        </>
      ) : pending ? (
        <ConfirmTwoFactorForm qrDataUrl={pending.qrDataUrl} secret={pending.secret} />
      ) : (
        <>
          <p className="text-sm text-muted">
            با برنامه‌ای مثل Google Authenticator، Microsoft Authenticator یا Aegis، هنگام ورود علاوه بر رمز یک کد ۶ رقمی هم لازم می‌شود.
          </p>
          <form action={startTwoFactorAction}>
            <Button type="submit">شروع فعال‌سازی</Button>
          </form>
        </>
      )}
    </Card>
  );
}

export default function AdminSecurityPage() {
  return (
    <SecurityPage role="SUPER_ADMIN" path="/admin/security">
      <TwoFactorCard />
    </SecurityPage>
  );
}
