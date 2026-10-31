import "server-only";
import { fakeGateway } from "./providers/fake";

// Provider-agnostic payment gateway. Real providers (Zarinpal, IDPay, bank IPGs) are NOT
// integrated yet: see providers/README.md. Only the FAKE provider exists, for tests/dev.

export type CreateResult = { authority: string; redirectUrl: string };
export type VerifyResult = { ok: true; refId: string; amountRials: bigint } | { ok: false; error: string };

export interface PaymentGateway {
  name: string;
  /** Registers a payment with the provider; the customer is redirected to `redirectUrl`. */
  createPayment(input: { amountRials: bigint; callbackUrl: string; description: string }): Promise<CreateResult>;
  /** Server-side verification with the provider. Never trust the callback query alone. */
  verify(input: { authority: string; amountRials: bigint }): Promise<VerifyResult>;
}

/** The fake provider may run in development, or against a test database (e2e runs a production build on *_test). */
export function fakeAllowed() {
  if (process.env.NODE_ENV !== "production") return true;
  try {
    return new URL(process.env.DATABASE_URL ?? "").pathname.replace("/", "").endsWith("_test");
  } catch {
    return false;
  }
}

/** The configured gateway, or null when online payment is not available (then the UI says so). */
export function getGateway(): PaymentGateway | null {
  const p = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (p === "fake" && fakeAllowed()) return fakeGateway;
  // "zarinpal" | "idpay" | bank IPGs: adapters not implemented yet (owner has not chosen a provider).
  return null;
}

export function siteBaseUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}
