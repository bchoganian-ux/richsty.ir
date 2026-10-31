import { getCurrentUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { readPrivateUpload } from "@/lib/uploads/service";

// Admin-only preview of an entry's PRIVATE original (?kind=before|after). Everyone else: 404.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN" || user.mustChangePassword) return notFound;
  const { id } = await params;
  const e = await db.portfolioEntry.findUnique({ where: { id: id.slice(0, 40) }, select: { beforeUploadId: true, afterUploadId: true } });
  if (!e) return notFound;
  const kind = new URL(req.url).searchParams.get("kind") === "after" ? "after" : "before";
  const data = await readPrivateUpload(kind === "after" ? e.afterUploadId : e.beforeUploadId, true);
  if (!data) return notFound;
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
