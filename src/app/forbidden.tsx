import type { Metadata } from "next";
import { Forbidden } from "@/components/forbidden";

// Rendered with HTTP 403 when a page calls forbidden() (requireRolePage does for the wrong role).
export const metadata: Metadata = { title: "دسترسی ندارید", robots: { index: false } };

export default function ForbiddenPage() {
  return <Forbidden />;
}
