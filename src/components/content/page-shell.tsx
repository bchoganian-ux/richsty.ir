import type { ReactNode } from "react";

/** Common layout for public content pages: one h1, readable width. */
export function PageShell({ title, lead, children, wide = false }: { title: string; lead?: string | null; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "mx-auto max-w-6xl px-4 py-12 md:py-16" : "mx-auto max-w-3xl px-4 py-12 md:py-16"}>
      <h1 className="text-3xl font-black md:text-4xl" data-testid="page-title">
        {title}
      </h1>
      {lead && <p className="mt-3 text-muted">{lead}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}
