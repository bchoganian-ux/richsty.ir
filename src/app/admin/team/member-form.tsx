"use client";

import { useActionState, useEffect, useRef } from "react";
import { createTeamMemberAction, updateTeamMemberAction } from "@/lib/cms/content-actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { ImageInput } from "@/components/admin/image-input";

type Member = {
  id: string;
  displayName: string;
  title: string | null;
  bio: string | null;
  specialties: string[];
  userId: string | null;
  isPublished: boolean;
  photo: { url: string; alt: string } | null;
};

/** Edit form when `member` is given, otherwise the "add" form. */
export function TeamMemberForm({ member, stylists }: { member?: Member; stylists: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(member ? updateTeamMemberAction : createTeamMemberAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const p = member ? `tm-${member.id}` : "tm-new";
  const err = state?.fieldErrors ?? {};
  useEffect(() => {
    if (!member && state?.success) ref.current?.reset();
  }, [member, state?.success, state?.at]);

  return (
    <ActionForm ref={ref} action={action} className="space-y-3" data-testid={member ? "team-member-form" : "team-member-add-form"}>
      <FormAlerts state={state} />
      {member && <input type="hidden" name="id" value={member.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${p}-name`} name="displayName" label="نام نمایشی" required maxLength={100} defaultValue={member?.displayName} error={err.displayName} />
        <Field id={`${p}-title`} name="title" label="سمت (اختیاری)" placeholder="آرایشگر ارشد" maxLength={100} defaultValue={member?.title ?? ""} error={err.title} />
      </div>
      <TextArea id={`${p}-bio`} name="bio" label="معرفی کوتاه (اختیاری)" rows={3} maxLength={2000} defaultValue={member?.bio ?? ""} error={err.bio} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          id={`${p}-specialties`}
          name="specialties"
          label="تخصص‌ها (با ، جدا کنید)"
          maxLength={500}
          defaultValue={member?.specialties.join("، ") ?? ""}
          error={err.specialties ?? Object.entries(err).find(([k]) => k.startsWith("specialties."))?.[1]}
        />
        <Select id={`${p}-user`} name="userId" label="حساب آرایشگر (اختیاری، نمایش داده نمی‌شود)" defaultValue={member?.userId ?? ""} error={err.userId}>
          <option value="">— بدون اتصال —</option>
          {stylists.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>
      <ImageInput prefix={p} fileName="photo" altName="photoAlt" label="عکس (اختیاری)" current={member?.photo ?? null} fileError={err.photo} altError={err.photoAlt} removable />
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox id={`${p}-published`} name="isPublished" label="منتشر شود" defaultChecked={member?.isPublished ?? false} />
        <Button type="submit" size="sm" variant={member ? "secondary" : "primary"} disabled={pending} className="ms-auto">
          {pending ? "در حال ذخیره…" : member ? "ذخیره" : "افزودن"}
        </Button>
      </div>
    </ActionForm>
  );
}
