import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guard";
import { dashboardPathFor } from "@/lib/auth/roles";

export default async function DashboardRedirect() {
  const user = await requireUser("/dashboard");
  redirect(dashboardPathFor(user.role));
}
