// Ledger reconciliation. No "@/..." imports: also used by scripts/finance-reconcile.ts (run with tsx).

type Raw = { $queryRawUnsafe<T = unknown>(sql: string): Promise<T> };

export type ReconcileResult = {
  checkedWallets: number;
  checkedTransactions: number;
  walletMismatches: { walletId: string; key: string; cachedBalance: string; ledgerSum: string }[];
  unbalancedTransactions: { transactionId: string; idempotencyKey: string; sum: string; entries: number }[];
  ok: boolean;
};

/** Compares every wallet's cachedBalance with the sum of its entries, and checks each transaction sums to 0 with ≥ 2 entries. */
export async function reconcile(client: Raw): Promise<ReconcileResult> {
  const wallets = await client.$queryRawUnsafe<{ id: string; key: string; cachedBalance: bigint; ledgerSum: bigint | string | null }[]>(
    "SELECT w.id, w.`key`, w.cachedBalance, COALESCE(SUM(e.amount), 0) AS ledgerSum FROM Wallet w LEFT JOIN LedgerEntry e ON e.walletId = w.id GROUP BY w.id, w.`key`, w.cachedBalance",
  );
  const txns = await client.$queryRawUnsafe<{ id: string; idempotencyKey: string; total: bigint | string | null; n: bigint | number }[]>(
    "SELECT t.id, t.idempotencyKey, COALESCE(SUM(e.amount), 0) AS total, COUNT(e.id) AS n FROM LedgerTransaction t LEFT JOIN LedgerEntry e ON e.transactionId = t.id GROUP BY t.id, t.idempotencyKey",
  );
  const walletMismatches = wallets
    .filter((w) => BigInt(w.cachedBalance) !== BigInt(w.ledgerSum ?? 0))
    .map((w) => ({ walletId: w.id, key: w.key, cachedBalance: String(w.cachedBalance), ledgerSum: String(w.ledgerSum ?? 0) }));
  const unbalancedTransactions = txns
    .filter((t) => BigInt(t.total ?? 0) !== 0n || Number(t.n) < 2)
    .map((t) => ({ transactionId: t.id, idempotencyKey: t.idempotencyKey, sum: String(t.total ?? 0), entries: Number(t.n) }));
  return { checkedWallets: wallets.length, checkedTransactions: txns.length, walletMismatches, unbalancedTransactions, ok: walletMismatches.length === 0 && unbalancedTransactions.length === 0 };
}
