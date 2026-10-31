import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { ensureWallet, LedgerError, post, reverseInTx, validateEntries, walletBalance, walletKey, FINANCE_TX } from "@/lib/finance/ledger";
import { reconcile } from "@/lib/finance/reconcile";
import { resetDb } from "../support/reset";

beforeEach(async () => {
  await resetDb();
});

let seq = 0;
async function user(role: "CUSTOMER" | "STYLIST" = "CUSTOMER") {
  return db.user.create({ data: { name: `u${++seq}`, phone: `0916${String(1000000 + seq)}`, passwordHash: await hashPassword("a-long-password"), role } });
}
const fund = (ownerId: string, amount: bigint, key: string) =>
  post({ type: "ADJUSTMENT", idempotencyKey: key, description: "شارژ تست", entries: [{ wallet: { type: "ADJUSTMENTS" }, amount: -amount }, { wallet: { type: "CUSTOMER", ownerId }, amount }] });

describe("double entry", () => {
  it("rejects fewer than 2 entries, zero amounts and unbalanced sums", () => {
    expect(() => validateEntries([{ amount: 5n }])).toThrow(LedgerError);
    expect(() => validateEntries([{ amount: 5n }, { amount: -4n }])).toThrow(/صفر/);
    expect(() => validateEntries([{ amount: 0n }, { amount: 0n }])).toThrow(LedgerError);
    expect(() => validateEntries([{ amount: 5n }, { amount: -5n }])).not.toThrow();
  });

  it("posts balanced entries and updates cached balances in the same transaction", async () => {
    const u = await user();
    await fund(u.id, 1000n, "k1");
    expect(await walletBalance({ type: "CUSTOMER", ownerId: u.id })).toBe(1000n);
    expect(await walletBalance({ type: "ADJUSTMENTS" })).toBe(-1000n);
    const t = await db.ledgerTransaction.findUniqueOrThrow({ where: { idempotencyKey: "k1" }, include: { entries: true } });
    expect(t.entries.reduce((s, e) => s + e.amount, 0n)).toBe(0n);
    expect((await reconcile(db)).ok).toBe(true);
  });

  it("same idempotency key twice → one transaction (also in parallel)", async () => {
    const u = await user();
    const r = await Promise.all(Array.from({ length: 5 }, () => fund(u.id, 700n, "same-key")));
    expect(r.filter((x) => x.created)).toHaveLength(1);
    expect(await db.ledgerTransaction.count()).toBe(1);
    expect(await walletBalance({ type: "CUSTOMER", ownerId: u.id })).toBe(700n);
  });

  it("customer/stylist/salon wallets cannot go negative; clearing wallets can", async () => {
    const u = await user();
    await expect(
      post({ type: "ADJUSTMENT", idempotencyKey: "neg", description: "x", entries: [{ wallet: { type: "CUSTOMER", ownerId: u.id }, amount: -1n }, { wallet: { type: "ADJUSTMENTS" }, amount: 1n }] }),
    ).rejects.toThrow(/موجودی/);
    await expect(
      post({ type: "ADJUSTMENT", idempotencyKey: "neg2", description: "x", entries: [{ wallet: { type: "SALON_REVENUE" }, amount: -1n }, { wallet: { type: "ADJUSTMENTS" }, amount: 1n }] }),
    ).rejects.toThrow(/موجودی/);
    expect(await db.ledgerTransaction.count()).toBe(0);
    await post({ type: "PAYMENT", idempotencyKey: "gw", description: "x", entries: [{ wallet: { type: "GATEWAY_CLEARING" }, amount: -5n }, { wallet: { type: "SALON_REVENUE" }, amount: 5n }] });
    expect(await walletBalance({ type: "GATEWAY_CLEARING" })).toBe(-5n);
  });

  it("concurrent debits on one wallet: no lost updates, never below zero", async () => {
    const u = await user();
    await fund(u.id, 1000n, "seed");
    // 15 parallel debits of 100 from a balance of 1000: exactly 10 succeed.
    const r = await Promise.allSettled(
      Array.from({ length: 15 }, (_, i) =>
        post({ type: "ADJUSTMENT", idempotencyKey: `d${i}`, description: "برداشت", entries: [{ wallet: { type: "CUSTOMER", ownerId: u.id }, amount: -100n }, { wallet: { type: "ADJUSTMENTS" }, amount: 100n }] }),
      ),
    );
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(10);
    expect(await walletBalance({ type: "CUSTOMER", ownerId: u.id })).toBe(0n);
    expect((await reconcile(db)).ok).toBe(true);
  });

  it("cross transfers A→B and B→A in parallel do not deadlock and keep totals", async () => {
    const a = await user();
    const b = await user();
    await fund(a.id, 5000n, "fa");
    await fund(b.id, 5000n, "fb");
    const transfer = (from: string, to: string, i: number) =>
      post({ type: "ADJUSTMENT", idempotencyKey: `t-${from}-${i}`, description: "انتقال", entries: [{ wallet: { type: "CUSTOMER", ownerId: from }, amount: -10n }, { wallet: { type: "CUSTOMER", ownerId: to }, amount: 10n }] });
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? transfer(a.id, b.id, i) : transfer(b.id, a.id, i))));
    expect((await walletBalance({ type: "CUSTOMER", ownerId: a.id })) + (await walletBalance({ type: "CUSTOMER", ownerId: b.id }))).toBe(10000n);
    expect(await db.ledgerTransaction.count()).toBe(22);
    expect((await reconcile(db)).ok).toBe(true);
  });

  it("reversal posts opposite entries once and cannot reverse a reversal", async () => {
    const u = await user();
    const { transaction } = await fund(u.id, 300n, "rev-src");
    const r1 = await db.$transaction((tx) => reverseInTx(tx, transaction.id, "اشتباه", null), FINANCE_TX);
    const r2 = await db.$transaction((tx) => reverseInTx(tx, transaction.id, "اشتباه", null), FINANCE_TX);
    expect(r1.created).toBe(true);
    expect(r2.created).toBe(false);
    expect(await walletBalance({ type: "CUSTOMER", ownerId: u.id })).toBe(0n);
    await expect(db.$transaction((tx) => reverseInTx(tx, r1.transaction.id, "x", null), FINANCE_TX)).rejects.toThrow(LedgerError);
  });

  it("reconciliation detects a tampered cached balance and an unbalanced transaction", async () => {
    const u = await user();
    await fund(u.id, 1000n, "k");
    // Simulate tampering outside the app (direct SQL).
    await db.$executeRawUnsafe(`UPDATE Wallet SET cachedBalance = 999999 WHERE \`key\` = 'CUSTOMER:${u.id}'`);
    const t = await db.ledgerTransaction.findUniqueOrThrow({ where: { idempotencyKey: "k" } });
    await db.$executeRawUnsafe(`UPDATE LedgerEntry SET amount = amount + 1 WHERE transactionId = '${t.id}' AND amount > 0`);
    const r = await reconcile(db);
    expect(r.ok).toBe(false);
    expect(r.walletMismatches.map((m) => m.key)).toContain(`CUSTOMER:${u.id}`);
    expect(r.unbalancedTransactions.map((x) => x.idempotencyKey)).toEqual(["k"]);
  });

  it("wallet keys are unique per type and owner; creation is race-safe", async () => {
    const u = await user();
    const ids = await Promise.all(Array.from({ length: 5 }, () => ensureWallet({ type: "CUSTOMER", ownerId: u.id })));
    expect(new Set(ids).size).toBe(1);
    expect(walletKey({ type: "SALON_REVENUE" })).toBe("SALON_REVENUE");
    await expect(ensureWallet({ type: "CUSTOMER" })).rejects.toThrow(LedgerError);
  });
});

describe("append-only ledger (code scan)", () => {
  it("no code path updates or deletes ledger transactions or entries", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) {
          if (f !== "generated") walk(p);
        } else if (/\.(ts|tsx)$/.test(f)) files.push(p);
      }
    };
    walk(path.resolve(__dirname, "../../src"));
    const bad = /(ledgerTransaction|ledgerEntry)\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b|(UPDATE|DELETE\s+FROM)\s+`?(LedgerEntry|LedgerTransaction)\b/;
    expect(files.filter((f) => bad.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
