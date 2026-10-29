import Link from "next/link";
import type { PublicMenuItem } from "@/lib/cms/queries";

/** Renders a CMS menu link: internal paths via next/link, https links as plain anchors. */
export function MenuLink({ item, className }: { item: PublicMenuItem; className?: string }) {
  const newTab = item.openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  if (item.href.startsWith("/")) {
    return (
      <Link href={item.href} className={className} {...newTab}>
        {item.label}
      </Link>
    );
  }
  return (
    <a href={item.href} className={className} rel="noopener noreferrer" {...newTab}>
      {item.label}
    </a>
  );
}
