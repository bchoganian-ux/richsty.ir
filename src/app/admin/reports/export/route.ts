import { getCurrentUser } from "@/lib/auth/current-user";
import { reportCsv, reportQuerySchema, resolveRange } from "@/lib/reports/service";

// CSV export of the reports for one date range. SUPER_ADMIN only; everyone else gets 404.
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN" || user.mustChangePassword) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const q = reportQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const range = resolveRange(q);
  const csv = await reportCsv(q);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report-${range.from}-${range.to}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
