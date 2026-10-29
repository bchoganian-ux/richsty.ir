"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_STORAGE_KEY } from "./theme-script";

type Pref = "system" | "light" | "dark";
const NEXT: Record<Pref, Pref> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Pref, string> = { system: "تم: مطابق دستگاه", light: "تم: روشن", dark: "تم: تیره" };

function apply(pref: Pref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const el = document.documentElement;
  el.setAttribute("data-theme", dark ? "dark" : "light");
  el.setAttribute("data-theme-pref", pref);
}

export function ThemeToggle() {
  const [pref, setPref] = useState<Pref | null>(null);

  useEffect(() => {
    const p = (document.documentElement.getAttribute("data-theme-pref") as Pref) || "system";
    setPref(p);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if ((document.documentElement.getAttribute("data-theme-pref") || "system") === "system") apply("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function cycle() {
    const next = NEXT[pref ?? "system"];
    try {
      if (next === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
    apply(next);
    setPref(next);
  }

  const current = pref ?? "system";
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;
  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={`${LABEL[current]} (کلیک برای تغییر)`}
      title={LABEL[current]}
      data-testid="theme-toggle"
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-text hover:bg-surface-2"
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}
