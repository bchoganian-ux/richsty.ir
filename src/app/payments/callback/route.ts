import { handleCallback } from "@/lib/payments/service";

// Provider redirect after payment. Never trusts the query: handleCallback verifies server-side.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const query: Record<string, string> = {};
  for (const [k, v] of url.searchParams) if (k.length <= 32) query[k] = v.slice(0, 256);
  const r = await handleCallback(query);
  const target = r.path === "/" ? "/" : `${r.path}?payment=${r.outcome}`;
  // Same-origin path from our own DB (never from the query), resolved against this request's origin.
  return Response.redirect(new URL(target, url).toString(), 303);
}
