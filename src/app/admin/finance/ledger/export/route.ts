import { getCurrentUser } from "@/lib/auth/current-user";
import { ledgerCsv, ledgerQuerySchema } from "@/lib/finance/queries";

// CSV export of the filtered ledger. SUPER_ADMIN only; everyone else gets 404.
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN" || user.mustChangePassword) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const q = ledgerQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const csv = await ledgerCsv(q);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
