"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ResponsiveImg } from "@/components/ui/responsive-img";

export type Slide = { id: string; title: string; subtitle: string | null; image: { url: string; thumbUrl: string; alt: string; width: number; height: number } };

const INTERVAL = 5000;

/**
 * Accessible carousel: prev/next buttons, swipe, pauses on hover/focus, and NO autoplay when the user
 * prefers reduced motion. Slides are links to the portfolio detail page.
 */
export function PortfolioCarousel({ slides, label }: { slides: Slide[]; label: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true); // assume reduced until we know (no motion on first paint)
  const touchX = useRef<number | null>(null);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  useEffect(() => {
    if (reduced || paused || n < 2) return;
    const t = setInterval(() => go(1), INTERVAL);
    return () => clearInterval(t);
  }, [reduced, paused, n, go]);

  if (n === 0) return null;
  const s = slides[i];
  return (
    <div
      className="relative"
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      data-testid="portfolio-carousel"
      data-autoplay={!reduced && n > 1 ? "on" : "off"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      <div aria-live={reduced || paused ? "polite" : "off"} role="group" aria-roledescription="slide" aria-label={`${i + 1} از ${n}`} data-testid="carousel-slide" data-index={i}>
        <Link href={`/portfolio/${s.id}`} className="block overflow-hidden rounded-2xl border border-border bg-surface">
          <ResponsiveImg src={s.image.url} thumb={s.image.thumbUrl} alt={s.image.alt} width={s.image.width} height={s.image.height} sizes="(min-width: 1024px) 960px, 100vw" className="aspect-[4/3] w-full object-cover sm:aspect-[16/9]" />
          <span className="block p-4">
            <span className="block font-bold">{s.title}</span>
            {s.subtitle && <span className="block text-sm text-muted">{s.subtitle}</span>}
          </span>
        </Link>
      </div>
      {n > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" onClick={() => go(-1)} aria-label="اسلاید قبلی" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-surface-2" data-testid="carousel-prev">
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <span className="text-sm text-muted" aria-hidden="true">
            {(i + 1).toLocaleString("fa-IR")} / {n.toLocaleString("fa-IR")}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="اسلاید بعدی" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-surface-2" data-testid="carousel-next">
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
