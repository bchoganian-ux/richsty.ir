"use client";

import { useActionState, useEffect, useRef } from "react";
import { createTicketAction, replyTicketAction, saveTicketCategoryAction, ticketAdminAction, ticketStatusAction } from "@/lib/support/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

function FileInput({ error }: { error?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="ticket-attachment" className="block text-sm font-medium">
        تصویر پیوست (اختیاری، خصوصی)
      </label>
      <input id="ticket-attachment" name="attachment" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm" aria-invalid={!!error} />
      <p className="text-xs text-muted">JPG، PNG یا WebP، حداکثر ۵ مگابایت.</p>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function NewTicketForm({ categories, targets, related }: { categories: { id: string; name: string }[]; targets: { value: string; label: string }[]; related?: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(createTicketAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="new-ticket-form">
      <FormAlerts state={state} />
      <Field id="t-subject" name="subject" label="موضوع" required maxLength={150} error={err.subject} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="t-related" name="related" label="مرتبط با" defaultValue={related ?? ""}>
          <option value="">— موضوع عمومی —</option>
          {targets.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        {categories.length > 0 && (
          <Select id="t-category" name="categoryId" label="دسته" defaultValue="">
            <option value="">— انتخاب نشده —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      <TextArea id="t-description" name="description" label="توضیح" required rows={6} maxLength={5000} error={err.description} />
      <FileInput error={err.attachment} />
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ثبت…" : "ثبت تیکت"}
      </Button>
    </ActionForm>
  );
}

export function ReplyForm({ id, staff }: { id: string; staff: boolean }) {
  const [state, run, pending] = useActionState<FormState, FormData>(replyTicketAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.success) ref.current?.reset();
  }, [state?.success, state?.at]);
  return (
    <ActionForm ref={ref} action={run} className="space-y-3" data-testid="reply-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <TextArea id="reply-body" name="body" label="پیام" required rows={4} maxLength={5000} error={state?.fieldErrors?.body} />
      <FileInput error={state?.fieldErrors?.attachment} />
      {staff && <Checkbox id="reply-internal" name="internal" label="یادداشت داخلی (فقط برای مدیر و آرایشگر؛ مشتری نمی‌بیند)" />}
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ارسال…" : "ارسال"}
      </Button>
    </ActionForm>
  );
}

export function StatusButton({ id, to, label, danger }: { id: string; to: string; label: string; danger?: boolean }) {
  const [state, run, pending] = useActionState<FormState, FormData>(ticketStatusAction, undefined);
  return (
    <div className="space-y-1" data-testid={`ticket-status-${to}`}>
      <ActionForm
        action={(fd) => {
          if (!danger || confirm(`${label}؟`)) run(fd);
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="to" value={to} />
        <Button type="submit" size="sm" variant={danger ? "danger" : "secondary"} disabled={pending}>
          {label}
        </Button>
      </ActionForm>
      {state?.error && <p className="text-xs text-danger">{state.error}</p>}
    </div>
  );
}

export function AdminTicketPanel({
  id,
  assigneeId,
  priority,
  categoryId,
  admins,
  categories,
  priorities,
}: {
  id: string;
  assigneeId: string | null;
  priority: string;
  categoryId: string | null;
  admins: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  priorities: { value: string; label: string }[];
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(ticketAdminAction, undefined);
  return (
    <ActionForm action={run} className="space-y-3" data-testid="ticket-admin-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <Select id="ta-assignee" name="assignee" label="مسئول" defaultValue={assigneeId ?? ""}>
        <option value="">— بدون مسئول —</option>
        {admins.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </Select>
      <Select id="ta-priority" name="priority" label="اولویت" defaultValue={priority}>
        {priorities.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </Select>
      <Select id="ta-category" name="categoryId" label="دسته" defaultValue={categoryId ?? ""}>
        <option value="">— بدون دسته —</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ذخیره
      </Button>
    </ActionForm>
  );
}

export function TicketCategoryForm({ category }: { category?: { id: string; name: string; description: string | null; isActive: boolean } }) {
  const [state, run, pending] = useActionState<FormState, FormData>(saveTicketCategoryAction, undefined);
  const p = category ? `tc-${category.id}` : "tc-new";
  return (
    <ActionForm action={run} className="flex flex-wrap items-end gap-3" data-testid={category ? "ticket-category-form" : "ticket-category-add"}>
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="min-w-40 flex-1">
        <Field id={`${p}-name`} name="name" label="نام" required maxLength={100} defaultValue={category?.name} error={state?.fieldErrors?.name} />
      </div>
      <div className="min-w-40 flex-1">
        <Field id={`${p}-desc`} name="description" label="توضیح" maxLength={300} defaultValue={category?.description ?? ""} />
      </div>
      <Checkbox id={`${p}-active`} name="isActive" label="فعال" defaultChecked={category?.isActive ?? true} />
      <Button type="submit" size="sm" variant={category ? "secondary" : "primary"} disabled={pending}>
        {category ? "ذخیره" : "افزودن"}
      </Button>
      {state?.success && <span className="text-xs text-success">{state.success}</span>}
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
    </ActionForm>
  );
}
