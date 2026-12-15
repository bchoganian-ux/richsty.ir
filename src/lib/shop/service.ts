import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { Prisma } from "@/generated/prisma/client";
import { checkOrderTransition, type OrderParty, type OrderStatusName } from "./order-state";
import { postManualPayment } from "@/lib/payments/service";
import { notify } from "@/lib/notifications/service";
import { ORDER_STATUS_LABELS } from "./order-state";

export class ShopError extends Error {}

type Actor = { id: string; role: "SUPER_ADMIN" | "SALON_OWNER" | "STYLIST" | "CUSTOMER"; ip?: string | null };
export const MAX_QTY = 20;
const TX_OPTS = { maxWait: 15_000, timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

function customerOnly(actor: Actor) {
  if (actor.role !== "CUSTOMER") throw new ShopError("خرید از فروشگاه فقط با حساب مشتری ممکن است.");
}

// ---- Cart (server-side, per user) ----

async function sellable(productId: string) {
  return db.product.findFirst({ where: { id: productId, isActive: true, OR: [{ categoryId: null }, { category: { isActive: true } }] } });
}

/** Adds `qty` (or sets it when `set` is true). Quantity 0 with set removes the line. */
export async function updateCart(productId: string, qty: number, actor: Actor, opts: { set?: boolean } = {}) {
  customerOnly(actor);
  if (!Number.isInteger(qty) || qty < 0 || qty > MAX_QTY) throw new ShopError(`تعداد باید بین ۱ و ${MAX_QTY} باشد.`);
  if (opts.set && qty === 0) {
    await db.cartItem.deleteMany({ where: { userId: actor.id, productId } });
    return;
  }
  const p = await sellable(productId);
  if (!p) throw new ShopError("این محصول در دسترس نیست.");
  const current = await db.cartItem.findUnique({ where: { userId_productId: { userId: actor.id, productId } } });
  const next = opts.set ? qty : (current?.quantity ?? 0) + qty;
  if (next < 1 || next > MAX_QTY) throw new ShopError(`تعداد هر محصول در سبد حداکثر ${MAX_QTY} است.`);
  if (p.stock !== null && next > p.stock) throw new ShopError(p.stock === 0 ? "این محصول ناموجود است." : `فقط ${p.stock} عدد موجود است.`);
  await db.cartItem.upsert({ where: { userId_productId: { userId: actor.id, productId } }, create: { userId: actor.id, productId, quantity: next }, update: { quantity: next } });
}

/** Cart lines with current prices (strings for the UI) and the subtotal. */
export async function getCart(userId: string) {
  const items = await db.cartItem.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { product: { select: { id: true, slug: true, name: true, priceRials: true, stock: true, isActive: true } } },
  });
  const lines = items.map((i) => ({
    productId: i.productId,
    slug: i.product.slug,
    name: i.product.name,
    quantity: i.quantity,
    unitPriceRials: i.product.priceRials,
    lineTotalRials: i.product.priceRials * BigInt(i.quantity),
    available: i.product.isActive && (i.product.stock === null || i.product.stock >= i.quantity),
  }));
  return { lines, subtotalRials: lines.reduce((s, l) => s + l.lineTotalRials, 0n) };
}

// ---- Checkout ----

export type CheckoutInput = { fulfillment: "PICKUP" | "DELIVERY"; contactPhone: string; address: string | null; customerNote: string | null };

/**
 * Turns the cart into an order in one transaction: price snapshot from the product, and an atomic
 * conditional stock decrement (`stock >= qty`) per line, so parallel checkouts can never oversell.
 * Any line that fails rolls the whole order back. The cart is emptied, so a repeated submit finds
 * nothing to order (no duplicate order).
 */
export async function checkout(input: CheckoutInput, actor: Actor) {
  customerOnly(actor);
  if (input.fulfillment === "DELIVERY" && !input.address) throw new ShopError("برای ارسال، آدرس را وارد کنید.");
  const order = await db.$transaction(async (tx) => {
    // Lock this user's cart rows so two submits of the same cart run one after the other.
    const cart = await tx.$queryRaw<{ productId: string; quantity: number }[]>`SELECT productId, quantity FROM CartItem WHERE userId = ${actor.id} ORDER BY productId FOR UPDATE`;
    if (cart.length === 0) throw new ShopError("سبد خرید خالی است.");
    const items: { productId: string; name: string; unitPriceRials: bigint; quantity: number; lineTotalRials: bigint }[] = [];
    for (const line of cart) {
      const p = await tx.product.findFirst({ where: { id: line.productId, isActive: true } });
      if (!p) throw new ShopError("یکی از محصولات سبد دیگر فروخته نمی‌شود. سبد را بررسی کنید.");
      if (p.stock !== null) {
        const r = await tx.product.updateMany({ where: { id: p.id, stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } } });
        if (r.count !== 1) throw new ShopError(`موجودی «${p.name}» کافی نیست.`);
      }
      items.push({ productId: p.id, name: p.name, unitPriceRials: p.priceRials, quantity: line.quantity, lineTotalRials: p.priceRials * BigInt(line.quantity) });
    }
    const subtotal = items.reduce((s, i) => s + i.lineTotalRials, 0n);
    const o = await tx.order.create({
      data: {
        customerId: actor.id,
        status: "PENDING_PAYMENT",
        fulfillment: input.fulfillment,
        contactPhone: input.contactPhone,
        address: input.fulfillment === "DELIVERY" ? input.address : null,
        customerNote: input.customerNote,
        subtotalRials: subtotal,
        totalRials: subtotal,
        items: { create: items },
        history: { create: { fromStatus: null, toStatus: "PENDING_PAYMENT", actorId: actor.id } },
      },
    });
    await tx.cartItem.deleteMany({ where: { userId: actor.id } });
    return o;
  }, TX_OPTS);
  await audit({ action: "order.created", actorId: actor.id, targetType: "Order", targetId: order.id, ip: actor.ip, meta: { totalRials: order.totalRials.toString() } });
  return order;
}

// ---- Orders ----

const partyFor = (o: { customerId: string }, a: Actor): OrderParty | null => (a.role === "SUPER_ADMIN" ? "ADMIN" : a.role === "CUSTOMER" && o.customerId === a.id ? "CUSTOMER" : null);

/** Order with items and history, only for its customer or an admin (null otherwise). */
export async function getOrderForViewer(id: string, a: Actor) {
  const o = await db.order.findUnique({
    where: { id },
    include: {
      customer: { select: { name: true, phone: true } },
      items: { include: { product: { select: { slug: true } } } },
      history: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } },
    },
  });
  if (!o) return null;
  const party = partyFor(o, a);
  return party ? { order: o, party } : null;
}

/** Status change on the locked order row; restocks once when goods were never handed over. */
export async function changeOrderStatus(id: string, to: OrderStatusName, actor: Actor, reason: string | null = null, opts: { viaFinance?: boolean } = {}) {
  const r = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; customerId: string; status: OrderStatusName; fulfillment: "PICKUP" | "DELIVERY"; stockRestored: number | boolean }[]>`SELECT id, customerId, status, fulfillment, stockRestored FROM \`Order\` WHERE id = ${id} FOR UPDATE`;
    const o = rows[0];
    const party = o && partyFor(o, actor);
    if (!o || !party) throw new ShopError("سفارش پیدا نشد.");
    const check = checkOrderTransition(o.status, to, party, { fulfillment: o.fulfillment, reason, viaFinance: opts.viaFinance });
    if (!check.ok) throw new ShopError(check.error);
    if (check.noop) return { changed: false, from: o.status };
    let restore = false;
    if (check.rule.restock && !o.stockRestored) {
      const items = await tx.orderItem.findMany({ where: { orderId: id } });
      for (const i of items) await tx.product.updateMany({ where: { id: i.productId, stock: { not: null } }, data: { stock: { increment: i.quantity } } });
      restore = true;
    }
    if (to === "PAID") {
      const { totalRials } = await tx.order.findUniqueOrThrow({ where: { id }, select: { totalRials: true } });
      await postManualPayment(tx, { orderId: id, amountRials: totalRials, reason: reason ?? "", actorId: actor.id });
    }
    await tx.order.update({ where: { id }, data: { status: to, ...(restore ? { stockRestored: true } : {}) } });
    await tx.orderStatusHistory.create({ data: { orderId: id, fromStatus: o.status, toStatus: to, actorId: actor.id, reason: reason?.trim().slice(0, 500) || null } });
    if (o.customerId !== actor.id)
      await notify(tx, { userId: o.customerId, type: "order.status", title: "وضعیت سفارش شما تغییر کرد", body: `سفارش ${id.slice(-8).toUpperCase()}: ${ORDER_STATUS_LABELS[to]}`, link: `/account/orders/${id}` });
    return { changed: true, from: o.status };
  }, TX_OPTS);
  if (r.changed) await audit({ action: "order.status_changed", actorId: actor.id, targetType: "Order", targetId: id, ip: actor.ip, meta: { from: r.from, to, reason } });
  return r;
}

export async function listOrdersForCustomer(customerId: string) {
  return db.order.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, status: true, totalRials: true, createdAt: true, _count: { select: { items: true } } } });
}

export const ORDERS_PAGE_SIZE = 20;
export async function listOrdersForAdmin(q: { status?: OrderStatusName; page: number }) {
  const where = q.status ? { status: q.status } : {};
  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * ORDERS_PAGE_SIZE, take: ORDERS_PAGE_SIZE, select: { id: true, status: true, totalRials: true, createdAt: true, fulfillment: true, customer: { select: { name: true } }, _count: { select: { items: true } } } }),
  ]);
  return { total, rows, pages: Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)) };
}
