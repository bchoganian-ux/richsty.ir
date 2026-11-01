"use client";

import { useActionState } from "react";
import {
  createPackageAction,
  createProductAction,
  createServiceAction,
  setServiceStylistsAction,
  updatePackageAction,
  updateProductAction,
  updateServiceAction,
} from "@/lib/catalog/actions";
import type { FormState } from "@/lib/form";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/field";
import { FormAlerts } from "@/components/ui/form-alerts";
import { CATEGORY_ICONS } from "@/lib/catalog/icons";

type Option = { id: string; name: string };

function PriceField({ id, value, error, optional }: { id: string; value?: string | null; error?: string; optional?: boolean }) {
  return <Field id={id} name="priceRials" label={optional ? "قیمت (ریال؛ خالی = تعیین نشده)" : "قیمت (ریال)"} required={!optional} inputMode="numeric" dir="ltr" placeholder="1500000" defaultValue={value ?? ""} error={error} />;
}

function Submit({ pending, edit, label }: { pending: boolean; edit: boolean; label: string }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "در حال ذخیره…" : edit ? "ذخیره" : label}
    </Button>
  );
}

export type ServiceData = { id: string; categoryId: string | null; name: string; slug: string; description: string | null; icon: string | null; priceRials: string | null; durationMin: number | null; isActive: boolean; isBookable: boolean; isFeatured: boolean };

export function ServiceForm({ service, categories }: { service?: ServiceData; categories: Option[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(service ? updateServiceAction : createServiceAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="service-form">
      <FormAlerts state={state} />
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="svc-name" name="name" label="نام خدمت" required maxLength={120} defaultValue={service?.name} error={err.name} />
        <Field id="svc-slug" name="slug" label="نامک (آدرس: /services/…)" required dir="ltr" maxLength={80} defaultValue={service?.slug} error={err.slug} />
        <Select id="svc-category" name="categoryId" label="دسته" defaultValue={service?.categoryId ?? ""} error={err.categoryId}>
          <option value="">— بدون دسته —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select id="svc-icon" name="icon" label="آیکون" defaultValue={service?.icon ?? ""} error={err.icon}>
          <option value="">— بدون آیکون —</option>
          {Object.entries(CATEGORY_ICONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <PriceField id="svc-price" value={service?.priceRials} error={err.priceRials} optional />
        <Field id="svc-duration" name="durationMin" label="مدت (دقیقه، ۵ تا ۶۰۰؛ خالی = تعیین نشده)" inputMode="numeric" dir="ltr" defaultValue={service?.durationMin != null ? String(service.durationMin) : ""} error={err.durationMin} />
      </div>
      <TextArea id="svc-desc" name="description" label="توضیحات (اختیاری)" rows={4} maxLength={5000} defaultValue={service?.description ?? ""} error={err.description} />
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Checkbox id="svc-active" name="isActive" label="فعال (نمایش در سایت)" defaultChecked={service?.isActive ?? true} />
        <Checkbox id="svc-bookable" name="isBookable" label="قابل رزرو آنلاین" defaultChecked={service?.isBookable ?? true} />
        <Checkbox id="svc-featured" name="isFeatured" label="نمایش در صفحه اصلی" defaultChecked={service?.isFeatured ?? false} />
      </div>
      <p className="text-xs text-muted">تا قیمت و مدت تعیین نشده، خدمت در سایت با «تعیین نشده» نمایش داده می‌شود و قابل رزرو نیست.</p>
      <Submit pending={pending} edit={!!service} label="ساخت خدمت" />
    </ActionForm>
  );
}

export function StylistsForm({ serviceId, stylists, selected }: { serviceId: string; stylists: (Option & { status: string })[]; selected: string[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(setServiceStylistsAction, undefined);
  return (
    <ActionForm action={run} className="space-y-3" data-testid="stylists-form">
      <FormAlerts state={state} />
      <input type="hidden" name="id" value={serviceId} />
      {stylists.length === 0 ? (
        <p className="text-sm text-muted">هنوز حساب آرایشگری وجود ندارد. از بخش «کاربران» بسازید.</p>
      ) : (
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {stylists.map((s) => (
            <Checkbox key={s.id} id={`sty-${s.id}`} name="stylistIds" value={s.id} label={s.status === "ACTIVE" ? s.name : `${s.name} (غیرفعال)`} defaultChecked={selected.includes(s.id)} />
          ))}
        </div>
      )}
      <Button type="submit" size="sm" variant="secondary" disabled={pending || stylists.length === 0}>
        ذخیره آرایشگرها
      </Button>
    </ActionForm>
  );
}

export type PackageData = { id: string; name: string; slug: string; description: string | null; priceRials: string; durationMin: number | null; isActive: boolean; isBookable: boolean; serviceIds: string[] };

export function PackageForm({ pkg, services }: { pkg?: PackageData; services: (Option & { durationMin: number | null; isActive: boolean })[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(pkg ? updatePackageAction : createPackageAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="package-form">
      <FormAlerts state={state} />
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pkg-name" name="name" label="نام پکیج" required maxLength={120} defaultValue={pkg?.name} error={err.name} />
        <Field id="pkg-slug" name="slug" label="نامک (آدرس: /packages/…)" required dir="ltr" maxLength={80} defaultValue={pkg?.slug} error={err.slug} />
        <PriceField id="pkg-price" value={pkg?.priceRials} error={err.priceRials} />
        <Field id="pkg-duration" name="durationMin" label="مدت (دقیقه؛ خالی = جمع خدمات)" inputMode="numeric" dir="ltr" defaultValue={pkg?.durationMin != null ? String(pkg.durationMin) : ""} error={err.durationMin} />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">خدمات داخل پکیج</legend>
        {services.length === 0 ? (
          <p className="text-sm text-muted">ابتدا خدمت بسازید.</p>
        ) : (
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {services.map((s) => (
              <Checkbox key={s.id} id={`pkgsvc-${s.id}`} name="serviceIds" value={s.id} label={s.isActive ? s.name : `${s.name} (غیرفعال)`} defaultChecked={pkg?.serviceIds.includes(s.id)} />
            ))}
          </div>
        )}
        {err.serviceIds && <p className="text-sm text-danger">{err.serviceIds}</p>}
      </fieldset>
      <TextArea id="pkg-desc" name="description" label="توضیحات (اختیاری)" rows={4} maxLength={5000} defaultValue={pkg?.description ?? ""} error={err.description} />
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Checkbox id="pkg-active" name="isActive" label="فعال (نمایش در سایت)" defaultChecked={pkg?.isActive ?? true} />
        <Checkbox id="pkg-bookable" name="isBookable" label="قابل رزرو آنلاین" defaultChecked={pkg?.isBookable ?? true} />
      </div>
      <Submit pending={pending} edit={!!pkg} label="ساخت پکیج" />
    </ActionForm>
  );
}

export type ProductData = { id: string; categoryId: string | null; name: string; slug: string; description: string | null; priceRials: string; stock: number | null; isActive: boolean };

export function ProductForm({ product, categories }: { product?: ProductData; categories: Option[] }) {
  const [state, run, pending] = useActionState<FormState, FormData>(product ? updateProductAction : createProductAction, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <ActionForm action={run} className="space-y-4" data-testid="product-form">
      <FormAlerts state={state} />
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="prd-name" name="name" label="نام محصول" required maxLength={120} defaultValue={product?.name} error={err.name} />
        <Field id="prd-slug" name="slug" label="نامک (آدرس: /shop/…)" required dir="ltr" maxLength={80} defaultValue={product?.slug} error={err.slug} />
        <Select id="prd-category" name="categoryId" label="دسته" defaultValue={product?.categoryId ?? ""} error={err.categoryId}>
          <option value="">— بدون دسته —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <PriceField id="prd-price" value={product?.priceRials} error={err.priceRials} />
        <Field id="prd-stock" name="stock" label="موجودی (خالی = نامحدود)" inputMode="numeric" dir="ltr" defaultValue={product?.stock != null ? String(product.stock) : ""} error={err.stock} />
      </div>
      <TextArea id="prd-desc" name="description" label="توضیحات (اختیاری)" rows={4} maxLength={5000} defaultValue={product?.description ?? ""} error={err.description} />
      <Checkbox id="prd-active" name="isActive" label="فعال (نمایش در فروشگاه)" defaultChecked={product?.isActive ?? true} />
      <div>
        <Submit pending={pending} edit={!!product} label="ساخت محصول" />
      </div>
    </ActionForm>
  );
}
