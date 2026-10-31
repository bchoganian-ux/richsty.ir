/* eslint-disable @next/next/no-img-element -- our own pre-generated WebP variants (400 px + 1600 px), no image optimizer needed */
import type { ImgHTMLAttributes } from "react";

const THUMB = 400; // = THUMB_SIZE in src/lib/uploads/validate.ts (longest side)

/** Width of the 400 px variant of an image whose main variant is width×height. */
export function thumbWidth(width: number, height: number) {
  const longest = Math.max(width, height);
  return longest <= THUMB ? width : Math.round((width * THUMB) / longest);
}

/**
 * Uploaded image with both stored WebP variants in srcset, so phones load the small one.
 * Lazy + async decoding by default; pass priority for the main above-the-fold image.
 */
export function ResponsiveImg({
  src,
  thumb,
  width,
  height,
  sizes,
  priority,
  alt,
  ...rest
}: { src: string; thumb?: string | null; width: number; height: number; sizes: string; priority?: boolean; alt: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "width" | "height" | "sizes" | "alt" | "loading">) {
  const srcSet = thumb && thumb !== src ? `${thumb} ${thumbWidth(width, height)}w, ${src} ${width}w` : undefined;
  return <img src={src} srcSet={srcSet} sizes={srcSet ? sizes : undefined} width={width} height={height} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" {...(priority ? { fetchPriority: "high" as const } : {})} {...rest} />;
}
