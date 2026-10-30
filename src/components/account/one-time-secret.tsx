"use client";

import { useState } from "react";
import { Copy, KeyRound } from "lucide-react";

/** Shows a one-time value (temp password, recovery codes) with a copy button. It is never stored in plain text. */
export function OneTimeSecret({ label, values, testId = "one-time-secret" }: { label: string; values: string[]; testId?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 rounded-2xl border border-accent bg-surface-2 p-4" data-testid={testId}>
      <p className="flex items-center gap-2 text-sm font-medium">
        <KeyRound className="h-4 w-4 text-accent-text" aria-hidden />
        {label}
      </p>
      <ul className={values.length > 1 ? "grid gap-2 sm:grid-cols-2" : ""}>
        {values.map((v) => (
          <li key={v} dir="ltr" className="select-all rounded-lg border border-border bg-surface px-3 py-2 text-center font-mono text-base tracking-wider" data-testid="secret-value">
            {v}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(values.join("\n")).then(() => setCopied(true), () => setCopied(false));
        }}
        className="inline-flex items-center gap-1.5 text-sm text-accent-text"
      >
        <Copy className="h-4 w-4" aria-hidden />
        {copied ? "کپی شد" : "کپی"}
      </button>
    </div>
  );
}
