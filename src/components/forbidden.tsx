import { ShieldAlert } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export function Forbidden() {
  return (
    <div className="mx-auto max-w-md py-20 text-center" data-testid="forbidden">
      <ShieldAlert className="mx-auto h-10 w-10 text-danger" aria-hidden />
      <h1 className="mt-4 text-xl font-bold">دسترسی ندارید</h1>
      <p className="mt-2 text-muted">این بخش برای نقش کاربری شما در دسترس نیست.</p>
      <ButtonLink href="/dashboard" className="mt-6">
        رفتن به داشبورد من
      </ButtonLink>
    </div>
  );
}
