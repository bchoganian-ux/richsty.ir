// Static authorization inventory: every server action and route handler must reach a server-side guard.
// A new action without a guard (or a guard removed by mistake) fails this test.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const GUARD = /\b(assertRole|assertUser|requireUser|requireRolePage|getCurrentUser)\s*\(/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Splits a module into top-level function bodies: name → source (until the next top-level declaration). */
function functions(src: string) {
  const re = /^(export\s+)?(?:async\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?\()/gm;
  const marks: { name: string; exported: boolean; start: number }[] = [];
  for (const m of src.matchAll(re)) marks.push({ name: m[2] ?? m[3], exported: !!m[1], start: m.index! });
  return marks.map((m, i) => ({ ...m, body: src.slice(m.start, marks[i + 1]?.start ?? src.length) }));
}

/** Names of local helpers that (transitively) call a guard. */
function guardedHelpers(fns: ReturnType<typeof functions>) {
  const guarded = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const f of fns) {
      if (f.exported || guarded.has(f.name)) continue;
      const callsHelper = [...guarded].some((h) => new RegExp(`\\b${h}\\s*[(<]`).test(f.body));
      if (GUARD.test(f.body) || callsHelper) {
        guarded.add(f.name);
        changed = true;
      }
    }
  }
  return guarded;
}

// Public on purpose (each has its own protection, noted here).
const PUBLIC_ACTIONS: Record<string, string> = {
  "auth/actions.ts:loginAction": "rate limited; argon2 verify",
  "auth/actions.ts:registerAction": "rate limited; creates CUSTOMER only",
  "auth/actions.ts:logoutAction": "only deletes the caller's own session cookie",
  "auth/actions.ts:verifyTwoFactorAction": "needs the pending login-challenge cookie; rate limited",
  "cms/content-actions.ts:submitContactAction": "public contact form; rate limited",
  "applications/actions.ts:submitApplicationAction": "public cooperation form; honeypot, rate limited per IP and phone; creates a request only",
  "salons/actions.ts:registerSalonAction": "public salon registration; creates SALON_OWNER + Salon with unique phone",
};
const PUBLIC_ROUTES: Record<string, string> = {
  "api/health/route.ts": "uptime check; no data",
  "media/[file]/route.ts": "serves PUBLIC uploads only (DB-checked)",
  "og.png/route.tsx": "static share image",
  "payments/callback/route.ts": "gateway callback; verified server-to-server with the provider, idempotent",
  "payments/fake-submit/route.ts": "fake gateway; refused outside dev/test DB",
};

describe("authorization inventory", () => {
  const actionFiles = walk(path.join(root, "src")).filter((f) => /\.(ts|tsx)$/.test(f) && /^["']use server["']/m.test(readFileSync(f, "utf8")));

  it("finds the action modules", () => {
    expect(actionFiles.length).toBeGreaterThanOrEqual(12);
  });

  it("every exported server action reaches a server-side guard (or is a listed public action)", () => {
    const missing: string[] = [];
    let count = 0;
    for (const file of actionFiles) {
      const rel = path.relative(path.join(root, "src/lib"), file).replace(/\\/g, "/");
      const fns = functions(readFileSync(file, "utf8"));
      const helpers = guardedHelpers(fns);
      for (const f of fns.filter((x) => x.exported)) {
        count++;
        const ok = GUARD.test(f.body) || [...helpers].some((h) => new RegExp(`\\b${h}\\s*[(<]`).test(f.body));
        if (!ok && !PUBLIC_ACTIONS[`${rel}:${f.name}`]) missing.push(`${rel}:${f.name}`);
      }
    }
    expect(count).toBeGreaterThan(90);
    expect(missing).toEqual([]);
  });

  it("every route handler reaches a guard (or is a listed public route)", () => {
    const routes = walk(path.join(root, "src/app")).filter((f) => /[\\/]route\.tsx?$/.test(f));
    const missing = routes
      .map((f) => ({ rel: path.relative(path.join(root, "src/app"), f).replace(/\\/g, "/"), src: readFileSync(f, "utf8") }))
      .filter((r) => !PUBLIC_ROUTES[r.rel] && !GUARD.test(r.src) && !/\b(readPrivateBookingPhoto|canAccess|ticketParty|assertBookingAccess|loadForUser)\b/.test(r.src))
      .map((r) => r.rel);
    expect(missing).toEqual([]);
  });

  it("public allowlist entries still exist (no stale exceptions)", () => {
    const all = actionFiles.map((f) => path.relative(path.join(root, "src/lib"), f).replace(/\\/g, "/") + "\n" + readFileSync(f, "utf8")).join("\n");
    for (const key of Object.keys(PUBLIC_ACTIONS)) expect(all).toContain(`export async function ${key.split(":")[1]}`);
  });
});
