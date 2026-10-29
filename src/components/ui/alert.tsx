import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Alert({ tone = "danger", children }: { tone?: "danger" | "success"; children: ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-4 py-3 text-sm",
        tone === "danger" ? "border-danger/40 bg-danger-bg text-danger" : "border-success/40 bg-success-bg text-success",
      )}
    >
      {children}
    </div>
  );
}
