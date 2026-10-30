import { ArrowDown, ArrowUp } from "lucide-react";
import { ConfirmDeleteButton } from "./confirm-delete";

/** Up/down buttons that post `id` + `direction` to a server action. */
export function MoveButtons({ id, action, first, last }: { id: string; action: (fd: FormData) => Promise<void>; first: boolean; last: boolean }) {
  return (
    <div className="flex gap-2 lg:flex-col">
      {(["up", "down"] as const).map((direction) => {
        const Icon = direction === "up" ? ArrowUp : ArrowDown;
        const label = direction === "up" ? "انتقال به بالا" : "انتقال به پایین";
        return (
          <form key={direction} action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="direction" value={direction} />
            <button
              type="submit"
              disabled={direction === "up" ? first : last}
              aria-label={label}
              title={label}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40"
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          </form>
        );
      })}
    </div>
  );
}

export { ConfirmDeleteButton };

export function StatusPill({ on, onLabel = "منتشرشده", offLabel = "پیش‌نویس" }: { on: boolean; onLabel?: string; offLabel?: string }) {
  return (
    <span className={on ? "rounded-full bg-success-bg px-2 py-0.5 text-xs text-success" : "rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted"}>
      {on ? onLabel : offLabel}
    </span>
  );
}
