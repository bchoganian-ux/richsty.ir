import { getCurrentUser } from "@/lib/auth/current-user";
import { applicationPhotoForViewer } from "@/lib/applications/service";
import { readPrivateUpload } from "@/lib/uploads/service";

// Private portfolio photos of cooperation requests: admins and senior stylists only. Everyone else: 404.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !/^[a-z0-9]{10,40}$/.test(id)) return notFound;
  const uploadId = await applicationPhotoForViewer(id, user.id);
  if (!uploadId) return notFound;
  const data = await readPrivateUpload(uploadId, new URL(req.url).searchParams.get("size") === "thumb");
  if (!data) return notFound;
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/webp", "Content-Length": String(data.length), "Cache-Control": "private, no-store", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff" },
  });
}
