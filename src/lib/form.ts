// Shared shapes for server-action forms (no "use server" here: plain helpers and types).
// `secret`/`secrets` carry one-time values (temp password, recovery codes) that are shown once and never stored in plain text.

export type FormState =
  | { error?: string; success?: string; at?: number; fieldErrors?: Record<string, string>; values?: Record<string, string>; secret?: string; secrets?: string[]; conflicts?: string[] }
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
