// Client IP for rate limits and audit logs.
//
// X-Forwarded-For is "client, proxy1, proxy2": every proxy APPENDS the address it received the request from, so
// only the rightmost entries (added by our own proxies) can be trusted; everything to their left may be forged by
// the client. TRUST_PROXY = number of reverse proxies in front of the app (nginx / LiteSpeed / Passenger = 1).
// The IP is the entry added by the outermost trusted proxy: list[length - TRUST_PROXY].
// TRUST_PROXY=0 means no proxy: the header is ignored (Next.js only fills it itself when the client did not).

export function trustedProxyHops(env = process.env.TRUST_PROXY): number {
  if (env === undefined || env.trim() === "") return 1;
  const n = Number(env);
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : 1;
}

const IP = /^[0-9a-fA-F:.]{2,45}$/;

export function clientIp(xff: string | null, realIp: string | null, hops = trustedProxyHops()): string | null {
  if (hops === 0) return null;
  const list = (xff ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = list.length >= hops ? list[list.length - hops] : (realIp?.trim() || null);
  return ip && IP.test(ip) ? ip : null;
}
