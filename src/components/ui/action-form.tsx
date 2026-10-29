"use client";

import { useTransition, type ComponentProps } from "react";

/**
 * Form that calls a server action without React's automatic form reset,
 * so the admin keeps their input when validation fails.
 */
export function ActionForm({ action, ...props }: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: (fd: FormData) => void }) {
  const [, startTransition] = useTransition();
  return (
    <form
      method="post"
      noValidate
      {...props}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    />
  );
}
