import { handleCallback } from "@/lib/payments/service";
import { siteBaseUrl } from "@/lib/payments/gateway";

// Provider redirect after payment. Never trusts the query: handleCallback verifies server-side.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const query: Record<string, string> = {};
  for (const [k, v] of url.searchParams) if (k.length <= 32) query[k] = v.slice(0, 256);
  const r = await handleCallback(query);
  const target = r.path === "/" ? "/" : `${r.path}?payment=${r.outcome}`;
  return Response.redirect(`${siteBaseUrl()}${target}`, 303);
}
