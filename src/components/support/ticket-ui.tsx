import Link from "next/link";
import { notFound } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { requireRolePage } from "@/lib/auth/guard";
import { can, TICKET_PRIORITIES, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, type TicketStatusName } from "@/lib/support/access";
import { getTicketForViewer } from "@/lib/support/service";
import { listAdmins, listTicketCategories } from "@/lib/support/queries";
import { formatJalaliDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { AdminTicketPanel, ReplyForm, StatusButton } from "./ticket-forms";

export function TicketStatusBadge({ status }: { status: TicketStatusName }) {
  const tone = status === "AWAITING_STAFF" || status === "OPEN" ? "bg-danger-bg text-danger" : status === "RESOLVED" ? "bg-success-bg text-success" : status === "AWAITING_CUSTOMER" ? "bg-surface-2 text-accent-text" : "bg-surface-2 text-muted";
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", tone)} data-testid="ticket-status">
      {TICKET_STATUS_LABELS[status]}
    </span>
  );
}

type Row = { id: string; subject: string; status: TicketStatusName; priority: keyof typeof TICKET_PRIORITY_LABELS; lastActivityAt: Date; customer: { name: string }; assignedTo: { name: string } | null; category: { name: string } | null };

export function TicketList({ rows, base, showCustomer, empty }: { rows: Row[]; base: string; showCustomer?: boolean; empty: string }) {
  if (rows.length === 0)
    return (
      <Card className="text-sm text-muted" data-testid="tickets-empty">
        {empty}
      </Card>
    );
  return (
    <Card className="p-0">
      <ul className="divide-y divide-border" data-testid="ticket-list">
        {rows.map((t) => (
          <li key={t.id} data-testid="ticket-row">
            <Link href={`${base}/${t.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{t.subject}</span>
                <span className="block text-xs text-muted">
                  {showCustomer && `${t.customer.name} · `}
                  {t.category?.name && `${t.category.name} · `}
                  اولویت {TICKET_PRIORITY_LABELS[t.priority]} · {formatJalaliDateTime(t.lastActivityAt)}
                  {showCustomer && t.assignedTo && ` · مسئول: ${t.assignedTo.name}`}
                </span>
              </span>
              <TicketStatusBadge status={t.status} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Ticket page for one role area. No access = 404 (same as missing). */
export async function TicketDetailPage({ id, role, base }: { id: string; role: Role; base: string }) {
  const { user, forbidden } = await requireRolePage([role], `${base}/${encodeURIComponent(id)}`);
  if (forbidden) return <Forbidden />;
  const data = await getTicketForViewer(id, { id: user.id, role: user.role });
  if (!data) notFound();
  const { ticket: t, party } = data;
  const st = { status: t.status, closedAt: t.closedAt };
  const staff = party !== "CUSTOMER";
  const [admins, categories] = party === "ADMIN" ? await Promise.all([listAdmins(), listTicketCategories()]) : [[], []];
  const buttons: { to: TicketStatusName; label: string; danger?: boolean }[] = [];
  if (can(party, "resolve", st)) buttons.push({ to: "RESOLVED", label: "علامت «حل‌شده»" });
  if (can(party, "close", st)) buttons.push({ to: "CLOSED", label: "بستن تیکت", danger: party === "CUSTOMER" });
  if (can(party, "reopen", st)) buttons.push({ to: "OPEN", label: "بازکردن دوباره" });
  if (can(party, "archive", st)) buttons.push({ to: "ARCHIVED", label: "بایگانی", danger: true });
  const att = (id: string) => (
    <a key={id} href={`/support/attachments/${id}`} target="_blank" rel="noopener">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, authorized route */}
      <img src={`/support/attachments/${id}?size=thumb`} alt="پیوست تیکت" width={96} height={96} className="h-24 w-24 rounded-lg border border-border object-cover" data-testid="ticket-attachment" />
    </a>
  );
  return (
    <>
      <AdminPageHeader title={t.subject} description={`${TICKET_STATUS_LABELS[t.status]} · اولویت ${TICKET_PRIORITY_LABELS[t.priority]}`}>
        <Link href={base} className="text-sm text-accent-text underline underline-offset-4">
          بازگشت به فهرست
        </Link>
      </AdminPageHeader>
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <Card className="space-y-2" data-testid="ticket-description">
            <p className="text-xs text-muted">
              {t.customer.name} · {formatJalaliDateTime(t.createdAt)}
            </p>
            <p className="whitespace-pre-line break-words">{t.description}</p>
            {t.attachments.length > 0 && <div className="flex flex-wrap gap-2">{t.attachments.map((a) => att(a.id))}</div>}
          </Card>
          <ol className="space-y-3" data-testid="ticket-messages">
            {t.messages.map((m) => (
              <li key={m.id}>
                <Card className={cn("space-y-2 p-4", m.isInternal && "border-dashed bg-surface-2")} data-testid={m.isInternal ? "internal-note" : "ticket-message"}>
                  <p className="text-xs text-muted">
                    {m.author.name}
                    {m.author.role !== "CUSTOMER" && " (مجموعه)"} · {formatJalaliDateTime(m.createdAt)}
                    {m.isInternal && " · یادداشت داخلی"}
                  </p>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                  {m.attachments.length > 0 && <div className="flex flex-wrap gap-2">{m.attachments.map((a) => att(a.id))}</div>}
                </Card>
              </li>
            ))}
          </ol>
          {can(party, "reply", st) ? (
            <Card>
              <ReplyForm id={t.id} staff={staff} />
            </Card>
          ) : (
            <Card className="text-sm text-muted">این تیکت {TICKET_STATUS_LABELS[t.status]} است و پیام جدید نمی‌پذیرد.</Card>
          )}
        </div>
        <div className="space-y-4">
          <Card className="space-y-2 text-sm" data-testid="ticket-meta">
            <p>
              وضعیت: <strong>{TICKET_STATUS_LABELS[t.status]}</strong>
            </p>
            {t.category && <p>دسته: {t.category.name}</p>}
            {t.booking && (
              <p>
                نوبت: {t.booking.itemName} ({t.booking.stylist.name})
              </p>
            )}
            {t.order && <p dir="ltr">Order {t.order.id.slice(-8).toUpperCase()}</p>}
            {t.product && <p>محصول: {t.product.name}</p>}
            {party === "ADMIN" && <p>مسئول: {t.assignedTo?.name ?? "—"}</p>}
            {buttons.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {buttons.map((b) => (
                  <StatusButton key={b.to} id={t.id} to={b.to} label={b.label} danger={b.danger} />
                ))}
              </div>
            )}
          </Card>
          {party === "ADMIN" && can(party, "assign", st) && (
            <Card>
              <AdminTicketPanel
                id={t.id}
                assigneeId={t.assignedTo?.id ?? null}
                priority={t.priority}
                categoryId={t.categoryId}
                admins={admins}
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                priorities={TICKET_PRIORITIES.map((p) => ({ value: p, label: TICKET_PRIORITY_LABELS[p] }))}
              />
            </Card>
          )}
          {staff && (
            <Card className="space-y-1 text-xs text-muted">
              <h2 className="text-sm font-bold text-text">تاریخچه</h2>
              <ol className="space-y-1" data-testid="ticket-events">
                {t.events.map((e) => (
                  <li key={e.id}>
                    {formatJalaliDateTime(e.createdAt)} · {e.actor?.name ?? "سیستم"} · {e.type}
                    {e.toValue && e.type === "STATUS" && ` → ${TICKET_STATUS_LABELS[e.toValue as TicketStatusName] ?? e.toValue}`}
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
