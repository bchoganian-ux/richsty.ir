import { db } from "@/lib/db";

export type RateLimitResult = { ok: boolean; remaining: number; resetAt: Date };

/**
 * Fixed-window limiter stored in the database (atomic upsert), so it works with
 * several Node processes on shared hosting. `key` should include the action and the subject,
 * e.g. "login:ip:1.2.3.4" or "login:phone:0912...".
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const now = new Date();
  const reset = new Date(now.getTime() + windowMs);
  const k = key.slice(0, 191);
  await db.$executeRaw`
    INSERT INTO RateLimit (\`key\`, \`count\`, resetAt) VALUES (${k}, 1, ${reset})
    ON DUPLICATE KEY UPDATE
      \`count\` = IF(resetAt <= ${now}, 1, \`count\` + 1),
      resetAt = IF(resetAt <= ${now}, ${reset}, resetAt)`;
  const row = await db.rateLimit.findUnique({ where: { key: k } });
  const count = row?.count ?? 1;
  return { ok: count <= limit, remaining: Math.max(0, limit - count), resetAt: row?.resetAt ?? reset };
}

export async function resetRateLimit(key: string) {
  await db.rateLimit.deleteMany({ where: { key: key.slice(0, 191) } });
}

/** Remove expired rows; safe to call from a cron job. */
export async function pruneRateLimits() {
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
}
