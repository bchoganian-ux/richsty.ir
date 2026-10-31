import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { PaymentGateway } from "../gateway";

// FAKE gateway for tests and local development only (see fakeAllowed()). It keeps its own
// "provider side" state in FakeGatewayPayment, so verification does not trust the callback.

export const fakeGateway: PaymentGateway = {
  name: "fake",
  async createPayment({ amountRials }) {
    const authority = `FAKE-${randomBytes(12).toString("hex")}`;
    await db.fakeGatewayPayment.create({ data: { authority, amountRials } });
    return { authority, redirectUrl: `/payments/fake/${authority}` };
  },
  async verify({ authority, amountRials }) {
    const p = await db.fakeGatewayPayment.findUnique({ where: { authority } });
    if (!p) return { ok: false, error: "unknown_authority" };
    if (!p.paid) return { ok: false, error: "not_paid" };
    if (p.amountRials !== amountRials) return { ok: false, error: "amount_mismatch" };
    return { ok: true, refId: `FAKE-REF-${authority.slice(5, 13)}`, amountRials: p.amountRials };
  },
};

/** Fake gateway page actions: the "customer" pays or cancels at the provider. */
export async function fakeMarkPaid(authority: string) {
  const r = await db.fakeGatewayPayment.updateMany({ where: { authority }, data: { paid: true } });
  return r.count === 1;
}
