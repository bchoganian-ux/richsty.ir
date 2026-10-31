import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { checkOrderTransition, ORDER_STATUSES, ORDER_TRANSITIONS, type OrderParty } from "@/lib/shop/order-state";
import * as shop from "@/lib/shop/service";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function mkUser(role: "SUPER_ADMIN" | "STYLIST" | "CUSTOMER") {
  const u = await db.user.create({ data: { name: `${role} ${++seq}`, phone: `0915${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
  return { id: u.id, role, ip: null } as const;
}
const product = (over: Record<string, unknown> = {}) => db.product.create({ data: { name: "شامپو", slug: `p-${++seq}`, priceRials: 500000n, stock: 5, ...over } });
const pickup = { fulfillment: "PICKUP" as const, contactPhone: "09120000000", address: null, customerNote: null };

describe("order state machine", () => {
  it("only listed transitions are allowed, per party; repeats are no-ops", () => {
    for (const from of ORDER_STATUSES)
      for (const to of ORDER_STATUSES)
        for (const party of ["CUSTOMER", "ADMIN"] as OrderParty[]) {
          const r = checkOrderTransition(from, to, party, { fulfillment: "DELIVERY", reason: "x" });
          if (from === to) expect(r).toEqual({ ok: true, noop: true });
          else if (!ORDER_TRANSITIONS.some((t) => t.from === from && t.to === to && t.parties.includes(party))) expect(r.ok, `${from}->${to} ${party}`).toBe(false);
        }
  });
  it("customer may only cancel an unpaid order; PAID is admin-only (manual)", () => {
    expect(checkOrderTransition("PENDING_PAYMENT", "CANCELLED", "CUSTOMER", { fulfillment: "PICKUP" }).ok).toBe(true);
    expect(checkOrderTransition("PENDING_PAYMENT", "PAID", "CUSTOMER", { fulfillment: "PICKUP" }).ok).toBe(false);
    expect(checkOrderTransition("PAID", "CANCELLED", "CUSTOMER", { fulfillment: "PICKUP" }).ok).toBe(false);
    expect(checkOrderTransition("PAID", "REFUND_PENDING", "ADMIN", { fulfillment: "PICKUP", reason: "" }).ok).toBe(false);
  });
  it("shipped only for delivery, ready-for-pickup only for pickup", () => {
    expect(checkOrderTransition("PROCESSING", "SHIPPED", "ADMIN", { fulfillment: "PICKUP" }).ok).toBe(false);
    expect(checkOrderTransition("PROCESSING", "SHIPPED", "ADMIN", { fulfillment: "DELIVERY" }).ok).toBe(true);
    expect(checkOrderTransition("PROCESSING", "READY_FOR_PICKUP", "ADMIN", { fulfillment: "DELIVERY" }).ok).toBe(false);
  });
});

describe("cart and checkout", () => {
  it("cart respects stock, max quantity and role", async () => {
    const c = await mkUser("CUSTOMER");
    const p = await product({ stock: 3 });
    await shop.updateCart(p.id, 2, c);
    await expect(shop.updateCart(p.id, 2, c)).rejects.toThrow(/۳|3/);
    await expect(shop.updateCart(p.id, 25, c, { set: true })).rejects.toThrow(shop.ShopError);
    await shop.updateCart(p.id, 3, c, { set: true });
    expect((await shop.getCart(c.id)).subtotalRials).toBe(1500000n);
    await shop.updateCart(p.id, 0, c, { set: true });
    expect((await shop.getCart(c.id)).lines).toHaveLength(0);
    await expect(shop.updateCart(p.id, 1, await mkUser("STYLIST"))).rejects.toThrow(/مشتری/);
    const off = await product({ isActive: false });
    await expect(shop.updateCart(off.id, 1, c)).rejects.toThrow(/در دسترس/);
  });

  it("checkout snapshots prices, decrements stock, empties the cart; repeat submit makes no second order", async () => {
    const c = await mkUser("CUSTOMER");
    const p = await product({ stock: 5, priceRials: 300000n });
    const unlimited = await product({ stock: null, priceRials: 100000n });
    await shop.updateCart(p.id, 2, c);
    await shop.updateCart(unlimited.id, 3, c);
    const o = await shop.checkout(pickup, c);
    expect(o).toMatchObject({ status: "PENDING_PAYMENT", subtotalRials: 900000n, totalRials: 900000n });
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(3);
    expect((await db.product.findUniqueOrThrow({ where: { id: unlimited.id } })).stock).toBeNull();
    await db.product.update({ where: { id: p.id }, data: { priceRials: 999999n } });
    const items = await db.orderItem.findMany({ where: { orderId: o.id }, orderBy: { unitPriceRials: "desc" } });
    expect(items.map((i) => [i.unitPriceRials, i.quantity, i.lineTotalRials])).toEqual([[300000n, 2, 600000n], [100000n, 3, 300000n]]);
    await expect(shop.checkout(pickup, c)).rejects.toThrow(/خالی/);
    expect(await db.order.count()).toBe(1);
    await expect(shop.checkout({ ...pickup, fulfillment: "DELIVERY" }, c)).rejects.toThrow(/آدرس/);
  });

  it("parallel checkouts of the last item: exactly one order, stock never below zero", async () => {
    const p = await product({ stock: 1 });
    const buyers = await Promise.all(Array.from({ length: 6 }, () => mkUser("CUSTOMER")));
    for (const b of buyers) await shop.updateCart(p.id, 1, b);
    const results = await Promise.allSettled(buyers.map((b) => shop.checkout(pickup, b)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r): r is PromiseRejectedResult => r.status === "rejected")) expect(r.reason).toBeInstanceOf(shop.ShopError);
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(0);
    expect(await db.order.count()).toBe(1);
  });

  it("the same customer submitting twice at once gets one order", async () => {
    const c = await mkUser("CUSTOMER");
    const p = await product({ stock: 10 });
    await shop.updateCart(p.id, 2, c);
    const r = await Promise.allSettled([shop.checkout(pickup, c), shop.checkout(pickup, c)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(8);
  });

  it("a failing line rolls the whole order back", async () => {
    const c = await mkUser("CUSTOMER");
    const a = await product({ stock: 5 });
    const b = await product({ stock: 1 });
    await shop.updateCart(a.id, 2, c);
    await shop.updateCart(b.id, 1, c);
    await db.product.update({ where: { id: b.id }, data: { stock: 0 } });
    await expect(shop.checkout(pickup, c)).rejects.toThrow(/موجودی/);
    expect((await db.product.findUniqueOrThrow({ where: { id: a.id } })).stock).toBe(5);
    expect(await db.order.count()).toBe(0);
    expect((await shop.getCart(c.id)).lines).toHaveLength(2);
  });
});

describe("order status changes", () => {
  it("customer cancels an unpaid order: stock comes back once; parallel repeats apply once", async () => {
    const c = await mkUser("CUSTOMER");
    const p = await product({ stock: 4 });
    await shop.updateCart(p.id, 3, c);
    const o = await shop.checkout(pickup, c);
    const r = await Promise.all(Array.from({ length: 4 }, () => shop.changeOrderStatus(o.id, "CANCELLED", c)));
    expect(r.filter((x) => x.changed)).toHaveLength(1);
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(4);
    expect(await db.orderStatusHistory.count({ where: { orderId: o.id, toStatus: "CANCELLED" } })).toBe(1);
  });

  it("admin flow: paid → processing → ready → delivered; refund restocks once", async () => {
    const c = await mkUser("CUSTOMER");
    const admin = await mkUser("SUPER_ADMIN");
    const p = await product({ stock: 2 });
    await shop.updateCart(p.id, 1, c);
    const o = await shop.checkout(pickup, c);
    await expect(shop.changeOrderStatus(o.id, "PAID", c, "x")).rejects.toThrow(shop.ShopError);
    await expect(shop.changeOrderStatus(o.id, "PAID", admin)).rejects.toThrow(/دلیل/); // manual payment needs a reason
    await shop.changeOrderStatus(o.id, "PAID", admin, "نقدی در سالن");
    for (const to of ["PROCESSING", "READY_FOR_PICKUP", "DELIVERED"] as const) await shop.changeOrderStatus(o.id, to, admin);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("DELIVERED");
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(1);
    // The manual payment is in the ledger (cash -> salon revenue).
    const manual = await db.ledgerTransaction.findUniqueOrThrow({ where: { idempotencyKey: `manual:order:${o.id}` }, include: { entries: true } });
    expect(manual.type).toBe("MANUAL_PAYMENT");
    expect(manual.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);

    await shop.updateCart(p.id, 1, c);
    const o2 = await shop.checkout(pickup, c);
    await shop.changeOrderStatus(o2.id, "PAID", admin, "کارت‌خوان");
    await expect(shop.changeOrderStatus(o2.id, "REFUND_PENDING", admin)).rejects.toThrow(/دلیل/);
    await shop.changeOrderStatus(o2.id, "REFUND_PENDING", admin, "مشتری انصراف داد");
    // REFUNDED only through the finance refund service (which posts the ledger refund once).
    await expect(shop.changeOrderStatus(o2.id, "REFUNDED", admin)).rejects.toThrow(/بازپرداخت/);
    const { completeRefund } = await import("@/lib/finance/settlements");
    expect(await completeRefund({ kind: "order", id: o2.id }, "EXTERNAL", "واریز کارت", admin)).toBe(true);
    expect(await completeRefund({ kind: "order", id: o2.id }, "EXTERNAL", "دوباره", admin)).toBe(false);
    expect((await db.order.findUniqueOrThrow({ where: { id: o2.id } })).status).toBe("REFUNDED");
    expect(await db.ledgerTransaction.count({ where: { type: "REFUND", orderId: o2.id } })).toBe(1);
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(1);
  });

  it("IDOR: other customers and stylists cannot see or change an order", async () => {
    const c = await mkUser("CUSTOMER");
    const p = await product();
    await shop.updateCart(p.id, 1, c);
    const o = await shop.checkout(pickup, c);
    for (const other of [await mkUser("CUSTOMER"), await mkUser("STYLIST")]) {
      expect(await shop.getOrderForViewer(o.id, other)).toBeNull();
      await expect(shop.changeOrderStatus(o.id, "CANCELLED", other)).rejects.toThrow("سفارش پیدا نشد.");
    }
    expect(await shop.getOrderForViewer(o.id, c)).not.toBeNull();
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PENDING_PAYMENT");
  });

  it("products in orders cannot be hard-deleted", async () => {
    const c = await mkUser("CUSTOMER");
    const admin = await mkUser("SUPER_ADMIN");
    const p = await product();
    await shop.updateCart(p.id, 1, c);
    await shop.checkout(pickup, c);
    const { deleteProduct, CatalogError } = await import("@/lib/catalog/service");
    await expect(deleteProduct(p.id, admin)).rejects.toThrow(CatalogError);
  });
});
