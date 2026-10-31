// npm run finance:reconcile — read-only check of the ledger against cached wallet balances.
// Exit code 0 = consistent, 2 = mismatches found, 1 = error.
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { reconcile } from "../src/lib/finance/reconcile";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://")) });

reconcile(db)
  .then((r) => {
    console.log(`Checked ${r.checkedWallets} wallets and ${r.checkedTransactions} transactions.`);
    for (const m of r.walletMismatches) console.log(`MISMATCH wallet ${m.key}: cached=${m.cachedBalance} ledger=${m.ledgerSum}`);
    for (const t of r.unbalancedTransactions) console.log(`UNBALANCED transaction ${t.idempotencyKey}: sum=${t.sum} entries=${t.entries}`);
    console.log(r.ok ? "OK: ledger is consistent." : "PROBLEMS FOUND (see above). Do not edit the ledger; investigate and post corrections.");
    process.exitCode = r.ok ? 0 : 2;
  })
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
