// Shared shapes for server-action forms (no "use server" here: plain helpers and types).

export type FormState =
  | { error?: string; success?: string; at?: number; fieldErrors?: Record<string, string>; values?: Record<string, string> }
  | undefined;

/** Zod issues -> { "a.0.b": "message" } (first message per field). `rename` maps the first path segment. */
export function fieldErrors(issues: { path: PropertyKey[]; message: string }[], rename: Record<string, string> = {}) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const [head, ...rest] = i.path.map(String);
    const k = [rename[head ?? ""] ?? head ?? "form", ...rest].join(".");
    out[k] ??= i.message;
  }
  return out;
}
