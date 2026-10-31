import { LayoutDashboard, LogOut, Menu, UserRound } from "lucide-react";
import { getMenu } from "@/lib/cms/queries";
import { getCurrentUser } from "@/lib/auth/current-user";
import { dashboardPathFor, ROLE_LABELS } from "@/lib/auth/roles";
import { logoutAction } from "@/lib/auth/actions";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "./logo";
import { MenuLink } from "./menu-link";
import { ThemeToggle } from "./theme-toggle";
import { NotificationBell } from "./notification-bell";
import { unreadCount } from "@/lib/notifications/service";

export async function Header() {
  const [user, nav] = await Promise.all([getCurrentUser(), getMenu("HEADER")]);
  const unread = user && !user.mustChangePassword ? await unreadCount(user.id) : null;
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        {nav.length > 0 && (
        <details className="relative md:hidden">
          <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-border" aria-label="منو">
            <Menu className="h-5 w-5" aria-hidden />
          </summary>
          <nav className="absolute start-0 mt-2 w-48 rounded-xl border border-border bg-surface p-2 shadow-card">
            {nav.map((i) => (
              <MenuLink key={i.id} item={i} className="block rounded-lg px-3 py-2 hover:bg-surface-2" />
            ))}
          </nav>
        </details>
        )}
        <Logo />
        <nav className="ms-6 hidden items-center gap-1 md:flex" aria-label="منوی اصلی" data-testid="header-nav">
          {nav.map((i) => (
            <MenuLink key={i.id} item={i} className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text" />
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <ThemeToggle />
          {unread !== null && <NotificationBell initial={unread} />}
          {user ? (
            <div className="flex items-center gap-2" data-testid="auth-user">
              <span className="hidden items-center gap-1.5 text-sm sm:flex">
                <UserRound className="h-4 w-4 text-muted" aria-hidden />
                <span data-testid="user-name">{user.name}</span>
                <span className="text-xs text-muted">({ROLE_LABELS[user.role]})</span>
              </span>
              <ButtonLink href={dashboardPathFor(user.role)} size="sm" data-testid="dashboard-link">
                <LayoutDashboard className="h-4 w-4" aria-hidden />
                <span>داشبورد</span>
              </ButtonLink>
              <form action={logoutAction}>
                <button type="submit" className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text" aria-label="خروج" title="خروج" data-testid="logout">
                  <LogOut className="h-4 w-4" aria-hidden />
                </button>
              </form>
            </div>
          ) : (
            <div className="flex items-center gap-2" data-testid="auth-guest">
              <ButtonLink href="/login" variant="ghost" size="sm">
                ورود
              </ButtonLink>
              <ButtonLink href="/register" size="sm">
                ثبت‌نام
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
