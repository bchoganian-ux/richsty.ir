import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { CHALLENGE_COOKIE, findLoginChallenge } from "@/lib/auth/two-factor";
import { Card } from "@/components/ui/card";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = { title: "تأیید ورود", robots: { index: false } };

export default async function TwoFactorPage() {
  const challenge = await findLoginChallenge((await cookies()).get(CHALLENGE_COOKIE)?.value);
  return (
    <Card>
      <h1 className="text-2xl font-bold">تأیید ورود</h1>
      {challenge ? (
        <>
          <p className="mt-1 mb-6 text-sm text-muted">کد ۶ رقمی برنامه احراز هویت یا یکی از کدهای بازیابی را وارد کنید.</p>
          <TwoFactorForm />
        </>
      ) : (
        <p className="mt-3 text-sm text-muted" data-testid="twofa-expired">
          مهلت ورود تمام شده است.{" "}
          <Link href="/login" className="font-medium text-accent-text hover:underline">
            دوباره وارد شوید
          </Link>
        </p>
      )}
    </Card>
  );
}
