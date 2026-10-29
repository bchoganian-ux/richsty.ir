import Link from "next/link";
import { site } from "@/config/site";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label={`${site.nameFa} - صفحه اصلی`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#111] text-sm font-black text-[#f2c230] ring-1 ring-border" dir="ltr">
        RS
      </span>
      <span className="text-lg font-bold tracking-tight" dir="ltr">
        Rich <span className="text-accent-text">Style</span>
      </span>
    </Link>
  );
}
