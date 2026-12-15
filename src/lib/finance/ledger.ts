import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import type { LedgerTxnType, WalletType } from "@/generated/prisma/enums";

// Double-entry ledger. Every money movement is ONE LedgerTransaction with ≥ 2 entries summing to 0.
// Append-only: this module has no update/delete for transactions or entries; corrections are reversals.
// Concurrency: wallet rows are locked FOR UPDATE in a fixed order (by id) inside a READ COMMITTED
// transaction, then balances are checked and cachedBalance is updated in the same transaction.

export class LedgerError extends Error {}

export type Tx = Prisma.TransactionClient;
export const FINANCE_TX = { maxWait: 15_000, timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

/**
 * Runs a finance transaction. MariaDB may abort one of several parallel transactions with a deadlock
 * (e.g. two first-time inserts of the same wallet); Prisma reports it as P2034 and the whole
 * transaction is rolled back, so it is retried a few times. Idempotency keys are re-checked inside.
 */
export async function financeTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(fn, FINANCE_TX);
    } catch (e) {
      if (attempt >= 4 || !(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== "P2034") throw e;
      await new Promise((r) => setTimeout(r, 20 * attempt + Math.floor(Math.random() * 30)));
    }
  }
}

/** System wallets (no owner). Those that may go negative represent money outside the system. */
export const SYSTEM_WALLETS: Record<Exclude<WalletType, "CUSTOMER" | "STYLIST" | "SALON_OWNER">, { allowNegative: boolean }> = {
  SALON_REVENUE: { allowNegative: false },
  PLATFORM_REVENUE: { allowNegative: false },
  GATEWAY_CLEARING: { allowNegative: true },
  CASH_CLEARING: { allowNegative: true },
  PAYOUT_CLEARING: { allowNegative: true },
  REFUND_CLEARING: { allowNegative: true },
  ADJUSTMENTS: { allowNegative: true },
};

export type WalletRef = { type: WalletType; ownerId?: string | null };
export const walletKey = (w: WalletRef) => (w.ownerId ? `${w.type}:${w.ownerId}` : w.type);

/** Returns the wallet id, creating the wallet if needed (safe under concurrency). */
export async function ensureWallet(w: WalletRef, client: Tx | typeof db = db): Promise<string> {
  const key = walletKey(w);
  const found = await client.wallet.findUnique({ where: { key }, select: { id: true } });
  if (found) return found.id;
  if ((w.type === "CUSTOMER" || w.type === "STYLIST" || w.type === "SALON_OWNER") && !w.ownerId) throw new LedgerError("کیف پول کاربر بدون مالک ممکن نیست.");
  const allowNegative = w.type === "CUSTOMER" || w.type === "STYLIST" || w.type === "SALON_OWNER" ? false : SYSTEM_WALLETS[w.type].allowNegative;
  try {
    return (await client.wallet.create({ data: { key, type: w.type, ownerId: w.ownerId ?? null, allowNegative }, select: { id: true } })).id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return (await client.wallet.findUniqueOrThrow({ where: { key }, select: { id: true } })).id;
    throw e;
  }
}

export type PostInput = {
  type: LedgerTxnType;
  idempotencyKey: string;
  description: string;
  entries: { wallet: WalletRef; amount: bigint }[];
  createdById?: string | null;
  bookingId?: string | null;
  orderId?: string | null;
  paymentId?: string | null;
  reversesId?: string | null;
};

/** Checks that apply before any DB work. */
export function validateEntries(entries: { amount: bigint }[]) {
  if (entries.length < 2) throw new LedgerError("هر تراکنش حداقل دو ردیف دارد.");
  if (entries.some((e) => typeof e.amount !== "bigint" || e.amount === 0n)) throw new LedgerError("مبلغ ردیف‌ها باید عدد صحیح غیرصفر باشد.");
  if (entries.reduce((s, e) => s + e.amount, 0n) !== 0n) throw new LedgerError("جمع ردیف‌های تراکنش باید صفر باشد.");
}

/**
 * Posts one transaction inside the caller's transaction `tx` (which must be READ COMMITTED).
 * Idempotent: if a transaction with the same key exists, it is returned and nothing is posted.
 */
export async function postInTx(tx: Tx, input: PostInput) {
  validateEntries(input.entries);
  // Merge entries per wallet so a wallet is locked/updated once.
  const byKey = new Map<string, { ref: WalletRef; amount: bigint }>();
  for (const e of input.entries) {
    const k = walletKey(e.wallet);
    byKey.set(k, { ref: e.wallet, amount: (byKey.get(k)?.amount ?? 0n) + e.amount });
  }
  const ids = new Map<string, string>();
  for (const [k, v] of byKey) ids.set(k, await ensureWallet(v.ref, tx));
  // Fixed lock order (wallet id) prevents deadlocks between transactions touching the same wallets.
  const sortedIds = [...new Set(ids.values())].sort();
  const locked = await tx.$queryRaw<{ id: string; cachedBalance: bigint; allowNegative: number | boolean }[]>`SELECT id, cachedBalance, allowNegative FROM Wallet WHERE id IN (${Prisma.join(sortedIds)}) ORDER BY id FOR UPDATE`;
  // Checked after the locks: a parallel request with the same key has committed by now.
  const existing = await tx.ledgerTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { transaction: existing, created: false };
  for (const [k, v] of byKey) {
    const w = locked.find((r) => r.id === ids.get(k))!;
    const next = BigInt(w.cachedBalance) + v.amount;
    if (next < 0n && !w.allowNegative) throw new LedgerError("موجودی کافی نیست.");
  }
  const transaction = await tx.ledgerTransaction.create({
    data: {
      type: input.type,
      idempotencyKey: input.idempotencyKey,
      description: input.description.slice(0, 500),
      createdById: input.createdById ?? null,
      bookingId: input.bookingId ?? null,
      orderId: input.orderId ?? null,
      paymentId: input.paymentId ?? null,
      reversesId: input.reversesId ?? null,
      entries: { create: [...byKey].filter(([, v]) => v.amount !== 0n).map(([k, v]) => ({ walletId: ids.get(k)!, amount: v.amount })) },
    },
  });
  for (const [k, v] of byKey) if (v.amount !== 0n) await tx.wallet.update({ where: { id: ids.get(k)! }, data: { cachedBalance: { increment: v.amount } } });
  return { transaction, created: true };
}

/** Posts in its own transaction. */
export function post(input: PostInput) {
  return financeTransaction((tx) => postInTx(tx, input));
}

/** Reverses a transaction once (key "reverse:<id>"): same wallets, opposite amounts. */
export async function reverseInTx(tx: Tx, transactionId: string, reason: string, actorId: string | null) {
  const t = await tx.ledgerTransaction.findUnique({ where: { id: transactionId }, include: { entries: { include: { wallet: true } } } });
  if (!t) throw new LedgerError("تراکنش پیدا نشد.");
  if (t.type === "REVERSAL") throw new LedgerError("برگشت یک برگشت مجاز نیست.");
  return postInTx(tx, {
    type: "REVERSAL",
    idempotencyKey: `reverse:${t.id}`,
    description: `برگشت: ${reason}`,
    entries: t.entries.map((e) => ({ wallet: { type: e.wallet.type, ownerId: e.wallet.ownerId }, amount: -e.amount })),
    createdById: actorId,
    bookingId: t.bookingId,
    orderId: t.orderId,
    paymentId: t.paymentId,
    reversesId: t.id,
  });
}

export async function walletBalance(ref: WalletRef) {
  const w = await db.wallet.findUnique({ where: { key: walletKey(ref) }, select: { cachedBalance: true } });
  return w?.cachedBalance ?? 0n;
}
