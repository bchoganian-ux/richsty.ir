import { getGateway } from "@/lib/payments/gateway";
import { fakeMarkPaid } from "@/lib/payments/providers/fake";

// FAKE gateway "pay"/"cancel" buttons (dev/test only). Marks the provider-side record and sends the
// browser to our callback, which still verifies server-side like with a real provider.
export async function POST(req: Request) {
  if (getGateway()?.name !== "fake") return new Response("Not found", { status: 404 });
  const fd = await req.formData();
  const authority = String(fd.get("authority") ?? "").slice(0, 128);
  const pay = fd.get("outcome") === "pay";
  if (pay) await fakeMarkPaid(authority);
  return Response.redirect(new URL(`/payments/callback?authority=${encodeURIComponent(authority)}&status=${pay ? "OK" : "NOK"}`, req.url).toString(), 303);
}
