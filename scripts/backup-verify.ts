// npm run backup:verify [-- <archive>] — restore test. Restores the latest backup (or the given archive) into a
// SEPARATE database (RESTORE_TEST_DB, default richstyle_restore_test), then checks row counts against the backup
// manifest and runs the ledger reconciliation on the restored copy. Never touches the main database or uploads.
// Exit code 0 = restore verified, 2 = problems found, 1 = error, 3 = refused.
import "dotenv/config";
import path from "node:path";
import { isSafeDbName, latestBackup, parseArgs, parseDbUrl } from "./backup-lib";
import { clientFor, compareCounts, restoreArchive, tableCounts } from "./backup-db";
import { reconcile } from "../src/lib/finance/reconcile";

const root = path.resolve(import.meta.dirname, "..");

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const cfg = parseDbUrl(url);
  const target = process.env.RESTORE_TEST_DB || "richstyle_restore_test";
  if (!isSafeDbName(target) || target === cfg.database || (process.env.TEST_DATABASE_URL && parseDbUrl(process.env.TEST_DATABASE_URL).database === target)) {
    console.error(`REFUSED: RESTORE_TEST_DB "${target}" must be a separate database (not the main or the test database).`);
    process.exitCode = 3;
    return;
  }
  const { positional } = parseArgs(process.argv.slice(2));
  const backupDir = path.resolve(root, process.env.BACKUP_DIR || "../richstyle-backups");
  const file = positional[0] ?? (await latestBackup(backupDir))?.file;
  if (!file) throw new Error(`No backup found in ${backupDir}. Run "npm run backup" first.`);
  console.log(`Restore test: ${path.basename(file)} → database "${target}"`);
  const started = Date.now();
  const manifest = await restoreArchive({ file, target, cfg });
  const db = clientFor(cfg, target);
  try {
    const counts = await tableCounts(db, target);
    const problems = compareCounts(manifest.tables, counts);
    const rec = await reconcile(db);
    const rows = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(`  tables: ${Object.keys(counts).length}, rows: ${rows}, time: ${((Date.now() - started) / 1000).toFixed(1)} s`);
    console.log(problems.length ? `  row counts: ${problems.length} difference(s)${manifest.countsExact ? "" : " (manifest approximate)"}` : "  row counts: match the backup manifest");
    for (const p of problems) console.log(`    ${p}`);
    console.log(`  ledger: ${rec.ok ? "consistent" : "PROBLEMS"} (${rec.checkedWallets} wallets, ${rec.checkedTransactions} transactions)`);
    const ok = rec.ok && (problems.length === 0 || !manifest.countsExact);
    console.log(ok ? "OK: backup restored and verified." : "FAILED: see above.");
    process.exitCode = ok ? 0 : 2;
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(`RESTORE TEST FAILED: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
