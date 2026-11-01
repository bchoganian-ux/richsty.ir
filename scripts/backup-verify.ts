// npm run backup:verify [-- <archive>] — restore test. Restores the latest backup (or the given archive) into a
// SEPARATE database, then checks row counts against the backup manifest and runs the ledger reconciliation on the
// restored copy. Never touches the main database or uploads.
// Target: RESTORE_TEST_DB if set; otherwise the automated-test database (TEST_DATABASE_URL, name must end in _test),
// which the app user already owns — no extra GRANT needed. That database is emptied before and after the check
// (the tests rebuild it with migrations), so no copy of real data is left behind.
// Exit code 0 = restore verified, 2 = problems found, 1 = error, 3 = refused.
import "dotenv/config";
import path from "node:path";
import { isSafeDbName, latestBackup, parseArgs, parseDbUrl } from "./backup-lib";
import type { PrismaClient } from "../src/generated/prisma/client";
import { clientFor, compareCounts, restoreArchive, tableCounts } from "./backup-db";
import { reconcile } from "../src/lib/finance/reconcile";

const root = path.resolve(import.meta.dirname, "..");

/** Drops every table of the target database (one connection, foreign key checks off). */
async function emptyDatabase(db: PrismaClient, database: string) {
  const rows = await db.$queryRaw<{ name: string }[]>`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ${database}`;
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
    for (const { name } of rows) if (/^[A-Za-z0-9_]+$/.test(name)) await tx.$executeRawUnsafe(`DROP TABLE IF EXISTS \`${name}\``);
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  });
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const cfg = parseDbUrl(url);
  const testDb = process.env.TEST_DATABASE_URL ? parseDbUrl(process.env.TEST_DATABASE_URL).database : null;
  const target = process.env.RESTORE_TEST_DB || testDb || "richstyle_restore_test";
  const isTestDb = target === testDb;
  if (!isSafeDbName(target) || target === cfg.database || (isTestDb && !target.endsWith("_test"))) {
    console.error(`REFUSED: restore target "${target}" must be a separate database (never the main database; the test database only if its name ends in _test).`);
    process.exitCode = 3;
    return;
  }
  const { positional } = parseArgs(process.argv.slice(2));
  const backupDir = path.resolve(root, process.env.BACKUP_DIR || "../richstyle-backups");
  const file = positional[0] ?? (await latestBackup(backupDir))?.file;
  if (!file) throw new Error(`No backup found in ${backupDir}. Run "npm run backup" first.`);
  console.log(`Restore test: ${path.basename(file)} → database "${target}"${isTestDb ? " (test database: emptied before and after)" : ""}`);
  const started = Date.now();
  const db = clientFor(cfg, target);
  try {
    if (isTestDb) await emptyDatabase(db, target); // tables the backup does not have would show up as differences
    const manifest = await restoreArchive({ file, target, cfg });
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
    if (isTestDb) await emptyDatabase(db, target).catch((e) => console.error(`warning: could not empty ${target}: ${e instanceof Error ? e.message : e}`));
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(`RESTORE TEST FAILED: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
