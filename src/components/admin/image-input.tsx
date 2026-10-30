import { Checkbox, Field } from "@/components/ui/field";

/** File input + alt text for an admin image, with the current image preview. */
export function ImageInput({
  prefix,
  fileName,
  altName,
  label,
  current,
  fileError,
  altError,
  removable = false,
}: {
  prefix: string;
  fileName: string;
  altName: string;
  label: string;
  current: { url: string; alt: string } | null;
  fileError?: string;
  altError?: string;
  removable?: boolean;
}) {
  const fileId = `${prefix}-${fileName}`;
  return (
    <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[5rem_1fr]">
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg bg-surface-2 text-xs text-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- small admin preview of our own /media file */}
        {current ? <img src={current.url} alt={current.alt} className="h-full w-full object-cover" /> : "بدون تصویر"}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor={fileId} className="block text-sm font-medium">
            {label}
          </label>
          <input
            id={fileId}
            name={fileName}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-invalid={!!fileError}
            aria-describedby={fileError ? `${fileId}-error` : undefined}
            className="block w-full text-sm file:me-3 file:rounded-lg file:border file:border-border file:bg-surface-2 file:px-3 file:py-1.5 file:text-text"
          />
          <p className="text-xs text-muted">JPG، PNG یا WebP، حداکثر ۵ مگابایت و ۴۰۰۰ پیکسل. تصویر به WebP تبدیل و اطلاعات متا حذف می‌شود.</p>
          {fileError && (
            <p id={`${fileId}-error`} className="text-sm text-danger">
              {fileError}
            </p>
          )}
        </div>
        <Field id={`${prefix}-${altName}`} name={altName} label="متن جایگزین تصویر (alt)" maxLength={150} defaultValue={current?.alt ?? ""} error={altError} />
        {removable && current && <Checkbox id={`${prefix}-remove-${fileName}`} name={`remove${fileName[0].toUpperCase()}${fileName.slice(1)}`} label="حذف تصویر فعلی" />}
      </div>
    </div>
  );
}
