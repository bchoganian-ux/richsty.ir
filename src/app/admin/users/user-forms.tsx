"use client";

import { useActionState } from "react";
import Link from "next/link";
import { changeRoleAction, createUserAction, deleteUserAction, resetPasswordAction, setSeniorAction, setStatusAction, updateUserAction } from "@/lib/users/actions";
import type { FormState } from "@/lib/form";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { OneTimeSecret } from "@/components/account/one-time-secret";

const ROLES = ["CUSTOMER", "STYLIST", "SUPER_ADMIN"] as const;

export function CreateUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createUserAction, undefined);
  const err = state?.fieldErrors ?? {};
  if (state?.secret)
    return (
      <div className="space-y-4">
        <FormAlerts state={state} />
        <OneTimeSecret label="رمز موقت (کاربر در اولین ورود باید آن را تغییر دهد)" values={[state.secret]} testId="temp-password" />
        <div className="flex flex-wrap gap-4 text-sm">
          {state.values?.id && (
            <Link href={`/admin/users/${state.values.id}`} className="text-accent-text underline underline-offset-4">
              مشاهده کاربر
            </Link>
          )}
          <Link href="/admin/users" className="text-accent-text underline underline-offset-4">
            بازگشت به فهرست
          </Link>
        </div>
      </div>
    );
  return (
    <ActionForm action={action} className="space-y-4" data-testid="create-user-form">
      <FormAlerts state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="cu-name" name="name" label="نام و نام خانوادگی" required maxLength={100} defaultValue={state?.values?.name} error={err.name} />
        <Field id="cu-phone" name="phone" label="شماره موبایل" required inputMode="tel" dir="ltr" placeholder="09xxxxxxxxx" defaultValue={state?.values?.phone} error={err.phone} />
        <Field id="cu-email" name="email" label="ایمیل (اختیاری)" type="email" dir="ltr" defaultValue={state?.values?.email} error={err.email} />
        <Select id="cu-role" name="role" label="نقش" defaultValue={state?.values?.role || "CUSTOMER"} error={err.role}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-xs text-muted">یک رمز موقت ساخته و فقط یک بار نمایش داده می‌شود. کاربر در اولین ورود باید رمز را عوض کند.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ساخت…" : "ساخت حساب"}
      </Button>
    </ActionForm>
  );
}

export function EditUserForm({ user }: { user: { id: string; name: string; phone: string; email: string | null } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateUserAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={action} className="space-y-4" data-testid="edit-user-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={user.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="eu-name" name="name" label="نام و نام خانوادگی" required maxLength={100} defaultValue={user.name} error={err.name} />
        <Field id="eu-phone" name="phone" label="شماره موبایل" required inputMode="tel" dir="ltr" defaultValue={user.phone} error={err.phone} />
        <Field id="eu-email" name="email" label="ایمیل (اختیاری)" type="email" dir="ltr" defaultValue={user.email ?? ""} error={err.email} />
      </div>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیره اطلاعات"}
      </Button>
    </ActionForm>
  );
}

export function RoleForm({ id, role }: { id: string; role: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeRoleAction, undefined);
  return (
    <ActionForm action={action} className="space-y-3" data-testid="role-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Select id="role" name="role" label="نقش" defaultValue={role}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          تغییر نقش
        </Button>
      </div>
      <p className="text-xs text-muted">با تغییر نقش، کاربر از همه دستگاه‌ها خارج می‌شود تا دسترسی جدید فوراً اعمال شود.</p>
    </ActionForm>
  );
}

function ConfirmActionForm({
  action,
  id,
  hidden = {},
  label,
  confirmText,
  variant = "secondary",
  testId,
  showSecret,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  id: string;
  hidden?: Record<string, string>;
  label: string;
  confirmText: string;
  variant?: "secondary" | "danger";
  testId: string;
  showSecret?: string;
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  return (
    <div className="space-y-3" data-testid={testId}>
      <FormAlerts state={state} />
      {state?.secret && showSecret && <OneTimeSecret label={showSecret} values={[state.secret]} testId="temp-password" />}
      <ActionForm
        action={(fd) => {
          if (confirm(confirmText)) run(fd);
        }}
      >
        <input type="hidden" name="id" value={id} />
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <Button type="submit" size="sm" variant={variant} disabled={pending}>
          {label}
        </Button>
      </ActionForm>
    </div>
  );
}

export function SeniorForm({ id, senior }: { id: string; senior: boolean }) {
  return (
    <ConfirmActionForm
      action={setSeniorAction}
      id={id}
      hidden={{ senior: senior ? "off" : "on" }}
      label={senior ? "برداشتن دسترسی آرایشگر ارشد" : "تبدیل به آرایشگر ارشد"}
      confirmText={senior ? "دسترسی آرایشگر ارشد برداشته شود؟" : "این آرایشگر به امور مالی (فقط مشاهده)، همه سفارش‌ها و رزرو و برنامه همه آرایشگرها دسترسی پیدا می‌کند. ادامه می‌دهید؟"}
      variant="secondary"
      testId="senior-form"
    />
  );
}

export function StatusForm({ id, status }: { id: string; status: "ACTIVE" | "INACTIVE" }) {
  const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  return (
    <ConfirmActionForm
      action={setStatusAction}
      id={id}
      hidden={{ status: next }}
      label={next === "INACTIVE" ? "غیرفعال کردن حساب" : "فعال کردن حساب"}
      confirmText={next === "INACTIVE" ? "حساب غیرفعال شود؟ کاربر از همه دستگاه‌ها خارج می‌شود." : "حساب فعال شود؟"}
      variant={next === "INACTIVE" ? "danger" : "secondary"}
      testId="status-form"
    />
  );
}

export function ResetPasswordForm({ id }: { id: string }) {
  return (
    <ConfirmActionForm
      action={resetPasswordAction}
      id={id}
      label="ساخت رمز موقت جدید"
      confirmText="رمز فعلی کاربر از کار می‌افتد و از همه دستگاه‌ها خارج می‌شود. ادامه می‌دهید؟"
      testId="reset-password-form"
      showSecret="رمز موقت جدید (کاربر در ورود بعدی باید آن را تغییر دهد)"
    />
  );
}

export function DeleteUserForm({ id }: { id: string }) {
  return (
    <ConfirmActionForm
      action={deleteUserAction}
      id={id}
      label="حذف کاربر"
      confirmText="کاربر حذف شود؟ (حذف نرم: سوابق حفظ می‌شود ولی ورود ممکن نیست.)"
      variant="danger"
      testId="delete-user-form"
    />
  );
}
