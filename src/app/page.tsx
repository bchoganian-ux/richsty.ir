import { CalendarCheck, Scissors, Sparkles } from "lucide-react";
import { site } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="py-16 md:py-24">
        <p className="text-sm font-medium text-accent-text">{site.name}</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight md:text-5xl">{site.tagline}</h1>
        <p className="mt-4 max-w-xl text-muted">
          نسخه اولیه سایت. صفحه‌های خدمات، نمونه‌کار و رزرو نوبت در فازهای بعدی اضافه می‌شوند.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/register" size="lg">
            ساخت حساب کاربری
          </ButtonLink>
          <ButtonLink href="/login" size="lg" variant="secondary">
            ورود
          </ButtonLink>
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-3" aria-label="ویژگی‌ها">
        {[
          { icon: Scissors, title: "خدمات تخصصی", text: "مدیریت خدمات و دسته‌بندی‌ها از پنل مدیریت." },
          { icon: CalendarCheck, title: "رزرو آنلاین", text: "انتخاب آرایشگر و زمان خالی (فاز چهار)." },
          { icon: Sparkles, title: "نمونه‌کارها", text: "قبل و بعد، فقط با رضایت مشتری (فاز هفت)." },
        ].map(({ icon: Icon, title, text }) => (
          <Card key={title}>
            <Icon className="h-6 w-6 text-accent-text" aria-hidden />
            <h2 className="mt-3 font-bold">{title}</h2>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
