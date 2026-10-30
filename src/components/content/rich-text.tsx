import { Fragment } from "react";
import Link from "next/link";
import { parseMarkdown, type Inline } from "@/lib/cms/markdown";
import { cn } from "@/lib/cn";

function Inlines({ items }: { items: Inline[] }) {
  return items.map((i, k) => {
    if (i.t === "bold") return <strong key={k}>{i.v}</strong>;
    if (i.t === "link")
      return i.href.startsWith("/") ? (
        <Link key={k} href={i.href} className="text-accent-text underline underline-offset-4">
          {i.v}
        </Link>
      ) : (
        <a key={k} href={i.href} target="_blank" rel="noopener noreferrer nofollow" className="text-accent-text underline underline-offset-4">
          {i.v}
        </a>
      );
    return <Fragment key={k}>{i.v}</Fragment>;
  });
}

/** Renders admin-written page text (limited Markdown) safely: no raw HTML is ever emitted. */
export function RichText({ source, className }: { source: string; className?: string }) {
  return (
    <div className={cn("space-y-4 leading-8", className)} data-testid="rich-text">
      {parseMarkdown(source).map((b, k) => {
        switch (b.t) {
          case "h2":
            return (
              <h2 key={k} className="pt-4 text-xl font-bold">
                <Inlines items={b.c} />
              </h2>
            );
          case "h3":
            return (
              <h3 key={k} className="pt-2 text-lg font-bold">
                <Inlines items={b.c} />
              </h3>
            );
          case "ul":
          case "ol": {
            const List = b.t;
            return (
              <List key={k} className={cn("space-y-1 ps-6", b.t === "ul" ? "list-disc" : "list-decimal")}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <Inlines items={it} />
                  </li>
                ))}
              </List>
            );
          }
          default:
            return (
              <p key={k}>
                {b.lines.map((l, j) => (
                  <Fragment key={j}>
                    {j > 0 && <br />}
                    <Inlines items={l} />
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
