"use client";

import { useId, useState } from "react";
import { ResponsiveImg } from "@/components/ui/responsive-img";

type Img = { url: string; thumbUrl?: string; alt: string; width: number; height: number };
const SIZES = "(min-width: 768px) 768px, 100vw";

/** Before/after comparison. The range input drives it: works with mouse, touch and keyboard (arrows, Home/End). */
export function BeforeAfter({ before, after }: { before: Img; after: Img }) {
  const [pos, setPos] = useState(50);
  const id = useId();
  return (
    <div className="space-y-3" data-testid="before-after">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface-2" style={{ aspectRatio: `${after.width} / ${after.height}` }}>
        <ResponsiveImg src={after.url} thumb={after.thumbUrl} alt={after.alt} width={after.width} height={after.height} sizes={SIZES} priority className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} aria-hidden="true">
          <ResponsiveImg src={before.url} thumb={before.thumbUrl} alt="" width={before.width} height={before.height} sizes={SIZES} priority className="h-full w-full object-cover" />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-surface shadow" style={{ left: `${pos}%` }} aria-hidden="true" />
        <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-xs">قبل</span>
        <span className="absolute top-2 right-2 rounded-full bg-surface/90 px-2 py-0.5 text-xs">بعد</span>
      </div>
      <label htmlFor={id} className="sr-only">
        مقایسه قبل و بعد (درصد نمایش تصویر قبل)
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        dir="ltr"
        className="w-full accent-accent"
        aria-valuetext={`${pos}٪ تصویر قبل`}
        data-testid="compare-range"
      />
      <p className="sr-only">{before.alt}</p>
    </div>
  );
}
