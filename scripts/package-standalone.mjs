// After `npm run build`: assembles a self-contained deploy folder in dist/richstyle (git-ignored).
// Contents: Next standalone server + static assets + Prisma migrations (for `prisma migrate deploy`)
// + .env.example + deployment docs. Never copies .env files, uploads, backups or test output.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = ".next/standalone";
const out = "dist/richstyle";
if (!existsSync(src) || !existsSync(".next/static")) {
  console.error("Run `npm run build` first (.next/standalone is missing).");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(src, out, { recursive: true });
cpSync(".next/static", join(out, ".next/static"), { recursive: true });
if (existsSync("public")) cpSync("public", join(out, "public"), { recursive: true });
cpSync("prisma/schema.prisma", join(out, "prisma/schema.prisma"));
cpSync("prisma/migrations", join(out, "prisma/migrations"), { recursive: true });
cpSync(".env.example", join(out, ".env.example"));
for (const doc of ["docs/DEPLOYMENT.md", "docs/BACKUP.md"]) if (existsSync(doc)) cpSync(doc, join(out, doc));

// Native packages: tracing copies the .node file but not the DLLs/shared libraries next to it
// (sharp's libvips). Copy those packages whole from node_modules.
for (const scope of ["@img", "@node-rs"]) {
  const dir = join(out, "node_modules", scope);
  if (!existsSync(dir)) continue;
  for (const pkg of readdirSync(dir)) if (existsSync(join("node_modules", scope, pkg))) cpSync(join("node_modules", scope, pkg), join(dir, pkg), { recursive: true });
}

// File tracing copies the whole project folder (dynamic fs paths), including .env and sources.
// Keep only what the server needs at runtime plus what this script added; delete everything else.
const keep = new Set([".next", "node_modules", "public", "prisma", "docs", "server.js", "package.json", ".env.example"]);
const removed = [];
for (const name of readdirSync(out)) {
  if (!keep.has(name)) {
    rmSync(join(out, name), { recursive: true, force: true });
    removed.push(name);
  }
}
// docs/: only the copied deployment docs (tracing may have brought others).
for (const name of readdirSync(join(out, "docs"))) if (!["DEPLOYMENT.md", "BACKUP.md"].includes(name)) rmSync(join(out, "docs", name), { recursive: true, force: true });
// prisma/: schema + migrations only (no seed with placeholder data, no local files).
for (const name of readdirSync(join(out, "prisma"))) if (!["schema.prisma", "migrations"].includes(name)) rmSync(join(out, "prisma", name), { recursive: true, force: true });

const size = (p) => (statSync(p).isDirectory() ? readdirSync(p).reduce((n, f) => n + size(join(p, f)), 0) : statSync(p).size);
writeFileSync(join(out, "PACKAGE_INFO.txt"), `Rich Style standalone package\nBuilt: ${new Date().toISOString()}\nStart: node server.js (set PORT, HOSTNAME and the variables from .env.example)\nSee docs/DEPLOYMENT.md\n`);
console.log(`Ready: ${out} (${(size(out) / 1048576).toFixed(1)} MB)${removed.length ? `; removed: ${removed.join(", ")}` : ""}`);
