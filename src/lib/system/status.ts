import "server-only";
import { readdir, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import pkg from "../../../package.json";

export const APP_VERSION: string = pkg.version;

/** Liveness + DB ping for uptime monitors. Never includes secrets, versions or error details. */
export async function healthCheck(): Promise<{ ok: boolean; db: "ok" | "down"; ms: number }> {
  const t = Date.now();
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return { ok: true, db: "ok", ms: Date.now() - t };
  } catch (error) {
    logger.error("health check: database unreachable", { error });
    return { ok: false, db: "down", ms: Date.now() - t };
  }
}

const BACKUP_RE = /^richstyle-(\d{8})-(\d{6})\.tar\.gz$/; // same naming as scripts/backup-lib.ts

export function backupDir() {
  return path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "..", "richstyle-backups"));
}

/** Newest archive in BACKUP_DIR (time from its name, UTC), or null. */
export async function lastBackup(dir = backupDir()): Promise<{ name: string; time: Date; bytes: number } | null> {
  let names: string[];
  try {
    names = (await readdir(dir)).filter((n) => BACKUP_RE.test(n)).sort();
  } catch {
    return null;
  }
  const name = names.at(-1);
  if (!name) return null;
  const [, d, t] = BACKUP_RE.exec(name)!;
  const time = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}Z`);
  return { name, time, bytes: (await stat(path.join(dir, name))).size };
}

/** Files and bytes in a flat upload folder. */
async function folderUsage(dir: string) {
  let files = 0;
  let bytes = 0;
  try {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (!e.isFile()) continue;
      files++;
      bytes += (await stat(path.join(dir, e.name))).size;
    }
  } catch {
    /* missing folder = empty */
  }
  return { files, bytes };
}

export async function systemStatus() {
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || "uploads");
  const [health, dbSize, migration, backup, priv, pub, disk] = await Promise.all([
    healthCheck(),
    db.$queryRawUnsafe<{ b: bigint | number | null }[]>("SELECT SUM(data_length + index_length) AS b FROM information_schema.tables WHERE table_schema = DATABASE()").then((r) => Number(r[0]?.b ?? 0)).catch(() => null),
    db.$queryRawUnsafe<{ m: string }[]>("SELECT migration_name AS m FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, migration_name DESC LIMIT 1").then((r) => r[0]?.m ?? null).catch(() => null),
    lastBackup(),
    folderUsage(path.join(uploadDir, "private")),
    folderUsage(path.join(uploadDir, "public")),
    statfs(uploadDir).then((s) => ({ free: Number(s.bavail) * Number(s.bsize), total: Number(s.blocks) * Number(s.bsize) })).catch(() => null),
  ]);
  return {
    health,
    dbSize,
    migration,
    backup,
    backupAgeHours: backup ? (Date.now() - backup.time.getTime()) / 3_600_000 : null,
    uploads: { private: priv, public: pub },
    disk,
    app: { version: APP_VERSION, node: process.version, env: process.env.NODE_ENV ?? "development", uptimeSec: Math.round(process.uptime()) },
  };
}
