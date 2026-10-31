// Shared, dependency-free helpers for the backup scripts (no "@/..." imports: run with tsx, unit-tested).
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const BACKUP_PREFIX = "richstyle-";
export const BACKUP_EXT = ".tar.gz";
const NAME_RE = /^richstyle-(\d{8})-(\d{6})\.tar\.gz$/;

export type DbConfig = { host: string; port: number; user: string; password: string; database: string };

/** mysql://user:pass@host:port/db?params → parts (password URL-decoded). */
export function parseDbUrl(url: string): DbConfig {
  const u = new URL(url.replace(/^mariadb:\/\//, "mysql://"));
  const database = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!u.hostname || !database) throw new Error("DATABASE_URL must include a host and a database name.");
  return { host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database };
}

export const isSafeDbName = (name: string) => /^[A-Za-z0-9_]{1,64}$/.test(name);

/**
 * Restore guard. Restoring into the main (live) database needs BOTH `--i-understand` and `--confirm <same name>`;
 * any other target only needs a safe name. Returns an error message, or null when allowed.
 */
export function checkRestoreTarget(o: { target: string | undefined; mainDb: string; iUnderstand: boolean; confirm: string | undefined }): string | null {
  if (!o.target) return "Missing --target <database>.";
  if (!isSafeDbName(o.target)) return `Invalid database name "${o.target}" (letters, digits and _ only).`;
  if (o.target === o.mainDb) {
    if (!o.iUnderstand || o.confirm !== o.mainDb)
      return `REFUSED: "${o.target}" is the main database. This would overwrite live data. Re-run with --i-understand --confirm ${o.mainDb} only after taking a fresh backup.`;
  }
  return null;
}

/** BACKUP_DIR must not be inside a web-served folder (public/, .next/, or the public uploads folder). */
export function checkBackupDir(dir: string, projectRoot: string, uploadDir: string): string | null {
  const d = path.resolve(dir);
  const inside = (parent: string) => {
    const rel = path.relative(path.resolve(parent), d);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  };
  for (const p of [path.join(projectRoot, "public"), path.join(projectRoot, ".next"), path.join(uploadDir, "public"), path.join(uploadDir, "private")])
    if (inside(p)) return `REFUSED: BACKUP_DIR (${d}) is inside ${path.resolve(p)}; use a folder outside the web root.`;
  return null;
}

export function backupName(now: Date): string {
  const s = now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15); // YYYYMMDD-HHMMSS (UTC)
  return `${BACKUP_PREFIX}${s}${BACKUP_EXT}`;
}

export function backupTime(name: string): Date | null {
  const m = NAME_RE.exec(name);
  if (!m) return null;
  const [d, t] = [m[1], m[2]];
  return new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}Z`);
}

/** Backups older than `days` (never the newest one, so at least one backup always remains). */
export function expiredBackups(names: string[], now: Date, days: number): string[] {
  const dated = names.map((n) => ({ n, t: backupTime(n) })).filter((x): x is { n: string; t: Date } => !!x.t).sort((a, b) => b.t.getTime() - a.t.getTime());
  const limit = now.getTime() - days * 86_400_000;
  return dated.slice(1).filter((x) => x.t.getTime() < limit).map((x) => x.n);
}

export async function listBackups(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((n) => NAME_RE.test(n)).sort();
  } catch {
    return [];
  }
}

export async function latestBackup(dir: string): Promise<{ file: string; time: Date; bytes: number } | null> {
  const names = await listBackups(dir);
  const n = names.at(-1);
  if (!n) return null;
  const file = path.join(dir, n);
  return { file, time: backupTime(n)!, bytes: (await stat(file)).size };
}

export function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--") && k !== "i-understand") flags[k] = argv[++i];
      else flags[k] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

export function bin(name: "mariadb-dump" | "mariadb"): string {
  const dir = process.env.MARIADB_BIN;
  return dir ? path.join(dir, process.platform === "win32" ? `${name}.exe` : name) : name;
}

/** Temporary client option file holding the credentials (never passed on the command line or printed). */
export async function withOptionFile<T>(db: DbConfig, fn: (file: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rs-db-"));
  const file = path.join(dir, "client.cnf");
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  await writeFile(file, `[client]\nuser="${esc(db.user)}"\npassword="${esc(db.password)}"\nhost="${esc(db.host)}"\nport=${db.port}\n`, { mode: 0o600 });
  try {
    return await fn(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Runs a program (no shell). Optional stdin file. Rejects with stderr on a non-zero exit. */
export function run(cmd: string, args: string[], opts: { stdinFile?: string; cwd?: string } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd: opts.cwd, stdio: [opts.stdinFile ? "pipe" : "ignore", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    p.stdout!.on("data", (d) => (out += d));
    p.stderr!.on("data", (d) => (err += d));
    p.on("error", (e) => reject(new Error(`${cmd}: ${e.message}`)));
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} exited with ${code}: ${err.trim().slice(0, 500)}`))));
    if (opts.stdinFile) createReadStream(opts.stdinFile).on("error", reject).pipe(p.stdin!);
  });
}

export type Manifest = {
  format: 1;
  createdAt: string;
  database: string;
  appVersion: string;
  latestMigration: string | null;
  tables: Record<string, number>;
  countsExact: boolean; // row counts identical before and after the dump (no writes in between)
  uploads: { private: number; public: number };
};
