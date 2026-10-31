import { readPublicMediaWithPolicy } from "@/lib/uploads/service";

// Serves public uploaded images. Only generated names of PUBLIC uploads are served.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const media = await readPublicMediaWithPolicy(file);
  if (!media) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const { data, revocable } = media;
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(data.length),
      // Portfolio copies can be withdrawn by the customer at any time → short cache, no shared caching.
      "Cache-Control": revocable ? "private, max-age=60, must-revalidate" : "public, max-age=31536000, immutable",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
