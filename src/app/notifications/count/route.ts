import { getCurrentUser } from "@/lib/auth/current-user";
import { unreadCount } from "@/lib/notifications/service";

// Unread count for the header bell (polled lightly by the client). Guests get 0.
export async function GET() {
  const user = await getCurrentUser();
  const unread = user && !user.mustChangePassword ? await unreadCount(user.id) : 0;
  return Response.json({ unread }, { headers: { "Cache-Control": "private, no-store" } });
}
