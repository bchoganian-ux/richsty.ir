import Link from "next/link";
import { Scissors } from "lucide-react";
import { site } from "@/config/site";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label={`${site.nameFa} - صفحه اصلی`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-fg shadow-sm ring-1 ring-border">
        <Scissors className="h-5 w-5" aria-hidden />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-base font-black tracking-tight">
          ریچ <span className="text-accent-text">استایل</span>
        </span>
        <span className="text-[10px] font-medium text-muted">آرایشگاه‌های مشهد</span>
      </span>
    </Link>
  );
}
