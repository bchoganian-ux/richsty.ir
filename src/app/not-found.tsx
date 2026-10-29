import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-5xl font-black text-accent-text">۴۰۴</p>
      <h1 className="mt-4 text-xl font-bold">صفحه پیدا نشد</h1>
      <p className="mt-2 text-muted">آدرس را بررسی کنید یا به صفحه اصلی برگردید.</p>
      <ButtonLink href="/" className="mt-6">
        صفحه اصلی
      </ButtonLink>
    </div>
  );
}
