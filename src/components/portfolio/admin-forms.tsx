"use client";

import { useActionState } from "react";
import { createManualEntryAction, deleteEntryAction, publishEntryAction, savePortfolioSettingsAction, unpublishEntryAction, updateEntryAction } from "@/lib/portfolio/actions";
import { deletePostAction, postStatusAction, savePostAction, saveTaxonomyAction } from "@/lib/blog/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "@/components/admin/image-input";

type Act = (s: FormState, fd: FormData) => Promise<FormState>;
type Opt = { id: string; name: string };

function Btn({ action, fields, label, testId, danger, confirmText }: { action: Act; fields: Record<string, string>; label: string; testId: string; danger?: boolean; confirmText?: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, undefined);
  return (
    <div className="space-y-1" data-testid={testId}>
      <ActionForm
        action={(fd) => {
          if (!confirmText || confirm(confirmText)) run(fd);
        }}
      >
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <Button type="submit" size="sm" variant={danger ? "danger" : "secondary"} disabled={pending}>
          {label}
        </Button>
      </ActionForm>
      {state?.error && <p className="max-w-56 text-xs text-danger">{state.error}</p>}
    </div>
  );
}

export const PublishButton = ({ id }: { id: string }) => <Btn action={publishEntryAction} fields={{ id }} label="انتشار" testId="pf-publish" />;
export const UnpublishButton = ({ id }: { id: string }) => <Btn action={unpublishEntryAction} fields={{ id }} label="برداشتن از سایت" testId="pf-unpublish" />;
export const DeleteEntryButton = ({ id }: { id: string }) => <Btn action={deleteEntryAction} fields={{ id }} label="حذف" testId="pf-delete" danger confirmText="این نمونه‌کار حذف شود؟" />;

export function EntryEditForm({ e, categories }: { e: { id: string; serviceName: string; description: string | null; categoryId: string | null; sortOrder: number }; categories: Opt[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(updateEntryAction, undefined);
  return (
    <ActionForm action={run} className="space-y-2" data-testid="pf-edit">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={e.id} />
      <div className="grid gap-2 sm:grid-cols-3">
        <Field id={`pf-${e.id}-name`} name="serviceName" label="عنوان" defaultValue={e.serviceName} maxLength={120} />
        <Select id={`pf-${e.id}-cat`} name="categoryId" label="دسته" defaultValue={e.categoryId ?? ""}>
          <option value="">—</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Field id={`pf-${e.id}-order`} name="sortOrder" label="ترتیب" inputMode="numeric" dir="ltr" defaultValue={String(e.sortOrder)} />
      </div>
      <TextArea id={`pf-${e.id}-desc`} name="description" label="توضیح (عمومی، بدون اطلاعات مشتری)" rows={2} maxLength={1000} defaultValue={e.description ?? ""} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        ذخیره
      </Button>
    </ActionForm>
  );
}

export function ManualEntryForm({ categories, stylists }: { categories: Opt[]; stylists: Opt[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(createManualEntryAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="pf-manual-form">
      <FormAlerts state={state} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="pm-name" name="serviceName" label="عنوان خدمت" required maxLength={120} error={err.serviceName} />
        <Select id="pm-cat" name="categoryId" label="دسته" defaultValue="">
          <option value="">—</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select id="pm-stylist" name="stylistId" label="آرایشگر" defaultValue="">
          <option value="">—</option>
          {stylists.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="pm-before" className="block text-sm font-medium">
            عکس قبل
          </label>
          <input id="pm-before" name="before" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm" />
          {err.before && <p className="text-sm text-danger">{err.before}</p>}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="pm-after" className="block text-sm font-medium">
            عکس بعد
          </label>
          <input id="pm-after" name="after" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm" />
          {err.after && <p className="text-sm text-danger">{err.after}</p>}
        </div>
      </div>
      <TextArea id="pm-desc" name="description" label="توضیح عمومی (اختیاری)" rows={2} maxLength={1000} />
      <div className="space-y-2 rounded-xl border border-danger/40 p-3">
        <Checkbox id="pm-confirm" name="consentConfirmed" label="تأیید می‌کنم رضایت صریح مشتری برای انتشار عمومی این عکس‌ها را دارم." />
        {err.consentConfirmed && <p className="text-sm text-danger">{err.consentConfirmed}</p>}
        <TextArea id="pm-decl" name="declaration" label="توضیح رضایت (چه کسی، کی، به چه شکل؛ ثبت می‌شود)" rows={2} maxLength={500} error={err.declaration} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال بارگذاری…" : "ثبت پیش‌نویس"}
      </Button>
    </ActionForm>
  );
}

export function PortfolioSettingsForm({ s, consentText, version }: { s: { autoPublish: boolean; defaultDescription: string | null }; consentText: string; version: number }) {
  const [state, run, pending] = useActionState<FormState, FormData>(savePortfolioSettingsAction, undefined);
  return (
    <ActionForm action={run} className="space-y-4" data-testid="pf-settings">
      <FormAlerts state={state} />
      <Checkbox id="ps-auto" name="autoPublish" label="انتشار خودکار وقتی مشتری اجازه انتشار عمومی داده است (پیش‌فرض: خاموش)" defaultChecked={s.autoPublish} />
      <Field id="ps-desc" name="defaultDescription" label="توضیح پیش‌فرض نمونه‌کارهای خودکار" maxLength={500} defaultValue={s.defaultDescription ?? ""} />
      <TextArea id="ps-text" name="consentText" label={`متن رضایت‌نامه (نسخه فعلی: ${version || "پیش‌فرض"}؛ تغییر = نسخه جدید)`} rows={6} maxLength={5000} defaultValue={consentText} />
      <Button type="submit" disabled={pending}>
        ذخیره
      </Button>
    </ActionForm>
  );
}

// ---- Blog ----

export function PostForm({
  post,
  categories,
  tags,
}: {
  post?: { id: string; title: string; slug: string; excerpt: string | null; body: string; categoryId: string | null; tagIds: string[]; seoTitle: string | null; seoDescription: string | null; image: { url: string; alt: string } | null };
  categories: Opt[];
  tags: Opt[];
}) {
  const [state, run, pending] = useActionState<FormState, FormData>(savePostAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="post-form">
      <FormAlerts state={state} />
      {post && <input type="hidden" name="id" value={post.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="bp-title" name="title" label="عنوان" required maxLength={150} defaultValue={post?.title} error={err.title} />
        <Field id="bp-slug" name="slug" label="نامک (آدرس: /blog/…)" required dir="ltr" maxLength={80} defaultValue={post?.slug} error={err.slug} />
        <Select id="bp-cat" name="categoryId" label="دسته" defaultValue={post?.categoryId ?? ""}>
          <option value="">—</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      {tags.length > 0 && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1 text-sm font-medium">برچسب‌ها</legend>
          {tags.map((t) => (
            <Checkbox key={t.id} id={`bp-tag-${t.id}`} name="tagIds" value={t.id} label={t.name} defaultChecked={post?.tagIds.includes(t.id)} />
          ))}
        </fieldset>
      )}
      <TextArea id="bp-excerpt" name="excerpt" label="خلاصه (اختیاری)" rows={2} maxLength={300} defaultValue={post?.excerpt ?? ""} error={err.excerpt} />
      <TextArea id="bp-body" name="body" label="متن (Markdown ساده؛ HTML اجرا نمی‌شود)" rows={14} maxLength={50000} defaultValue={post?.body ?? ""} error={err.body} />
      <ImageInput prefix="bp" fileName="image" altName="imageAlt" label="تصویر شاخص (اختیاری)" current={post?.image ?? null} fileError={err.image} altError={err.imageAlt} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="bp-seo-title" name="seoTitle" label="عنوان سئو (اختیاری)" maxLength={70} defaultValue={post?.seoTitle ?? ""} />
        <Field id="bp-seo-desc" name="seoDescription" label="توضیح سئو (اختیاری)" maxLength={170} defaultValue={post?.seoDescription ?? ""} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : post ? "ذخیره مطلب" : "ساخت پیش‌نویس"}
      </Button>
    </ActionForm>
  );
}

export const PostStatusButton = ({ id, status }: { id: string; status: "DRAFT" | "PUBLISHED" }) => (
  <Btn action={postStatusAction} fields={{ id, status }} label={status === "PUBLISHED" ? "انتشار" : "خارج کردن از انتشار"} testId={`post-${status}`} />
);
export const DeletePostButton = ({ id }: { id: string }) => <Btn action={deletePostAction} fields={{ id }} label="حذف مطلب" testId="post-delete" danger confirmText="این مطلب حذف شود؟" />;

export function TaxonomyForm({ kind, row }: { kind: "category" | "tag"; row?: { id: string; name: string; slug: string } }) {
  const [state, run, pending] = useActionState<FormState, FormData>(saveTaxonomyAction, undefined);
  const p = `${kind}-${row?.id ?? "new"}`;
  return (
    <ActionForm action={run} className="flex flex-wrap items-end gap-2" data-testid={`tax-${kind}-${row ? "row" : "new"}`}>
      <input type="hidden" name="kind" value={kind} />
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="min-w-36 flex-1">
        <Field id={`${p}-name`} name="name" label="نام" defaultValue={row?.name} maxLength={100} />
      </div>
      <div className="min-w-36 flex-1">
        <Field id={`${p}-slug`} name="slug" label="نامک" dir="ltr" defaultValue={row?.slug} maxLength={80} />
      </div>
      <Button type="submit" size="sm" variant={row ? "secondary" : "primary"} disabled={pending}>
        {row ? "ذخیره" : "افزودن"}
      </Button>
      {state?.error && <span className="w-full text-xs text-danger">{state.error}</span>}
    </ActionForm>
  );
}
