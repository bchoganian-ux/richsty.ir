// Database side of the backup scripts: row counts and restoring an archive into a target database.
import { readFile, mkdtemp, rm, cp, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { bin, type DbConfig, isSafeDbName, type Manifest, run, withOptionFile } from "./backup-lib";

export function clientFor(cfg: DbConfig, database = cfg.database) {
  const u = new URL(`mariadb://${cfg.host}:${cfg.port}/${database}`);
  u.username = encodeURIComponent(cfg.user);
  u.password = encodeURIComponent(cfg.password);
  return new PrismaClient({ adapter: new PrismaMariaDb(u.toString()) });
}

/** Exact row count of every base table. */
export async function tableCounts(db: PrismaClient, database: string) {
  const tables = await db.$queryRawUnsafe<{ t: string }[]>(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name",
    database,
  );
  const out: Record<string, number> = {};
  for (const { t } of tables) out[t] = Number((await db.$queryRawUnsafe<{ c: bigint }[]>(`SELECT COUNT(*) AS c FROM \`${t.replace(/`/g, "")}\``))[0].c);
  return out;
}

/**
 * Extracts the archive and imports db.sql into `target` (created if missing). Callers MUST run
 * checkRestoreTarget first. Uploads are only extracted when `uploadsDir` is given.
 */
export async function restoreArchive(o: { file: string; target: string; cfg: DbConfig; uploadsDir?: string }) {
  if (!isSafeDbName(o.target)) throw new Error("Invalid target database name.");
  await stat(o.file);
  const tmp = await mkdtemp(path.join(os.tmpdir(), "rs-restore-"));
  try {
    await run("tar", ["-xzf", path.resolve(o.file), "-C", tmp]);
    const manifest = JSON.parse(await readFile(path.join(tmp, "manifest.json"), "utf8")) as Manifest;
    await withOptionFile(o.cfg, async (opt) => {
      await run(bin("mariadb"), [`--defaults-extra-file=${opt}`, "--default-character-set=utf8mb4", "-e", `CREATE DATABASE IF NOT EXISTS \`${o.target}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`]);
      await run(bin("mariadb"), [`--defaults-extra-file=${opt}`, "--default-character-set=utf8mb4", o.target], { stdinFile: path.join(tmp, "db.sql") });
    });
    if (o.uploadsDir)
      for (const d of ["private", "public"]) {
        const src = path.join(tmp, d);
        if (await stat(src).then(() => true, () => false)) await cp(src, path.join(o.uploadsDir, d), { recursive: true, force: true });
      }
    return manifest;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

/** Compares restored row counts with the manifest. */
export function compareCounts(expected: Record<string, number>, actual: Record<string, number>) {
  const problems: string[] = [];
  for (const [t, n] of Object.entries(expected)) if (actual[t] !== n) problems.push(`${t}: expected ${n}, restored ${actual[t] ?? "missing"}`);
  for (const t of Object.keys(actual)) if (!(t in expected)) problems.push(`${t}: not in the backup manifest`);
  return problems;
}
