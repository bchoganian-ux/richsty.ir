"use client";

import { Trash2 } from "lucide-react";

/** Delete button that asks for confirmation, then posts `id` to the server action. */
export function ConfirmDeleteButton({ id, label, action }: { id: string; label: string; action: (fd: FormData) => Promise<void> }) {
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`«${label}» حذف شود؟`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" aria-label={`حذف ${label}`} title="حذف" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-danger hover:bg-danger-bg">
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </form>
  );
}
