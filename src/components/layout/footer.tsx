import { site } from "@/config/site";
import { Logo } from "./logo";

export function Footer() {
  const year = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric" }).format(new Date());
  return (
    <footer className="mt-24 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-3">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-muted">{site.tagline}</p>
        </div>
        <div className="text-sm text-muted">
          {/* Business details, links and legal pages become admin-editable in Phase Two. */}
        </div>
        <div aria-label="نمادهای اعتماد" className="text-sm text-muted">
          {/* Real trust badges only, managed by the admin (Phase Two). */}
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted">
        © {year} {site.nameFa}. همه حقوق محفوظ است.
      </div>
    </footer>
  );
}
