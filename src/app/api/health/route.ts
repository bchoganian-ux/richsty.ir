import { healthCheck } from "@/lib/system/status";

// Uptime monitoring: 200 {"status":"ok"} when the app and its database answer, 503 otherwise.
// Public on purpose; returns no versions, hosts or error details.
export const dynamic = "force-dynamic";

export async function GET() {
  const h = await healthCheck();
  return Response.json(
    { status: h.ok ? "ok" : "error", db: h.db, time: new Date().toISOString() },
    { status: h.ok ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}
