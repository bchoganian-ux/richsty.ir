"use client";

import { useActionState } from "react";
import { updatePageAction } from "@/lib/cms/content-actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";

type PageData = { id: string; title: string; slug: string; kind: string; body: string; isPublished: boolean; seoTitle: string; seoDescription: string };

export function PageForm({ page, system }: { page: PageData; system: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePageAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={action} className="space-y-6" data-testid="page-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={page.id} />
      <Card className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="title" name="title" label="عنوان" required maxLength={120} defaultValue={page.title} error={err.title} />
          {!system && (
            <>
              <Field id="slug" name="slug" label="نامک (آدرس: /p/…)" required dir="ltr" maxLength={80} defaultValue={page.slug} error={err.slug} />
              <Select id="kind" name="kind" label="نوع" defaultValue={page.kind} error={err.kind}>
                <option value="LEGAL">قوانین و مقررات (در فوتر نمایش داده می‌شود)</option>
                <option value="CUSTOM">صفحه دلخواه</option>
              </Select>
            </>
          )}
        </div>
        <TextArea id="body" name="body" label="متن صفحه" rows={16} maxLength={20000} defaultValue={page.body} error={err.body} />
        <div className="rounded-xl bg-surface-2 p-3 text-xs leading-6 text-muted">
          راهنما: «## » برای تیتر، «### » برای زیرتیتر، «- » برای فهرست، «1. » برای فهرست شماره‌دار، **متن** برای پررنگ و
          [متن لینک](/about) برای لینک. خط خالی یعنی پاراگراف جدید. کد HTML اجرا نمی‌شود و به‌صورت متن نمایش داده می‌شود.
        </div>
        <Checkbox id="isPublished" name="isPublished" label="منتشر شود" defaultChecked={page.isPublished} />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-bold">سئو</h2>
        <Field id="seoTitle" name="seoTitle" label="عنوان سئو (اختیاری، حداکثر ۷۰ کاراکتر)" maxLength={70} defaultValue={page.seoTitle} error={err.seoTitle} />
        <TextArea id="seoDescription" name="seoDescription" label="توضیح سئو (اختیاری، حداکثر ۱۷۰ کاراکتر)" rows={2} maxLength={170} defaultValue={page.seoDescription} error={err.seoDescription} />
      </Card>
      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" disabled={pending} className="shadow-card">
          {pending ? "در حال ذخیره…" : "ذخیره صفحه"}
        </Button>
      </div>
    </ActionForm>
  );
}
