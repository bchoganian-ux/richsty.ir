// npm run backup — consistent dump of the main database + uploaded files into one timestamped archive.
//   <BACKUP_DIR>/richstyle-YYYYMMDD-HHMMSS.tar.gz  containing  db.sql, manifest.json, private/, public/
// BACKUP_DIR (default: ../richstyle-backups, outside the project) must be outside the web root.
// BACKUP_RETENTION_DAYS (default 14): older archives are deleted after a successful backup (the newest is always kept).
// Exit code 0 = OK, 1 = error. Never prints credentials.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { clientFor, tableCounts } from "./backup-db";
import { backupName, bin, checkBackupDir, expiredBackups, listBackups, type Manifest, parseDbUrl, run, withOptionFile } from "./backup-lib";

const root = path.resolve(import.meta.dirname, "..");

async function countFiles(dir: string) {
  try {
    return (await readdir(dir)).length;
  } catch {
    return 0;
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const cfg = parseDbUrl(url);
  const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || "uploads");
  const backupDir = path.resolve(root, process.env.BACKUP_DIR || "../richstyle-backups");
  const retention = Number(process.env.BACKUP_RETENTION_DAYS || 14);
  if (!Number.isInteger(retention) || retention < 1) throw new Error("BACKUP_RETENTION_DAYS must be a whole number ≥ 1");
  const refused = checkBackupDir(backupDir, root, uploadDir);
  if (refused) throw new Error(refused);
  await mkdir(backupDir, { recursive: true });

  const now = new Date();
  const name = backupName(now);
  const staging = await mkdtemp(path.join(os.tmpdir(), "rs-backup-"));
  const db = clientFor(cfg);
  try {
    console.log(`Backing up database "${cfg.database}" and uploads…`);
    const before = await tableCounts(db, cfg.database);
    await withOptionFile(cfg, (opt) =>
      run(bin("mariadb-dump"), [
        `--defaults-extra-file=${opt}`,
        "--single-transaction", // consistent InnoDB snapshot without locking the site
        "--quick",
        "--skip-add-locks", // no LOCK TABLES in the dump: restores work without the LOCK TABLES privilege (shared hosting)
        "--routines",
        "--triggers",
        "--hex-blob",
        "--default-character-set=utf8mb4",
        `--result-file=${path.join(staging, "db.sql")}`,
        cfg.database,
      ]),
    );
    const after = await tableCounts(db, cfg.database);
    const exact = JSON.stringify(before) === JSON.stringify(after);
    const latest = await db.$queryRawUnsafe<{ m: string }[]>("SELECT migration_name AS m FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, migration_name DESC LIMIT 1").catch(() => []);
    const manifest: Manifest = {
      format: 1,
      createdAt: now.toISOString(),
      database: cfg.database,
      appVersion: JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version,
      latestMigration: latest[0]?.m ?? null,
      tables: before,
      countsExact: exact,
      uploads: { private: await countFiles(path.join(uploadDir, "private")), public: await countFiles(path.join(uploadDir, "public")) },
    };
    await writeFile(path.join(staging, "manifest.json"), JSON.stringify(manifest, null, 2));

    const tmpArchive = path.join(backupDir, `.${name}.partial`);
    const dirs = [];
    for (const d of ["private", "public"]) if (await stat(path.join(uploadDir, d)).then((s) => s.isDirectory(), () => false)) dirs.push(d);
    await run("tar", ["-czf", tmpArchive, "-C", staging, "db.sql", "manifest.json", ...(dirs.length ? ["-C", uploadDir, ...dirs] : [])]);
    const final = path.join(backupDir, name);
    await rename(tmpArchive, final); // only complete archives get the final name
    const size = (await stat(final)).size;
    console.log(`OK: ${final} (${(size / 1024 / 1024).toFixed(2)} MB)`);
    console.log(`   tables: ${Object.keys(before).length}, rows: ${Object.values(before).reduce((a, b) => a + b, 0)}, uploads: ${manifest.uploads.private} private + ${manifest.uploads.public} public files`);
    if (!exact) console.log("   note: rows changed during the dump; the dump itself is consistent, manifest counts are approximate.");

    for (const old of expiredBackups(await listBackups(backupDir), now, retention)) {
      await rm(path.join(backupDir, old), { force: true });
      console.log(`   removed old backup ${old} (older than ${retention} days)`);
    }
  } finally {
    await db.$disconnect();
    await rm(staging, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`BACKUP FAILED: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
