"use client";

import { Button } from "@/components/ui/button";

// Shown for unexpected errors. Details stay in the server log; users only see a digest id.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-xl font-bold">مشکلی پیش آمد</h1>
      <p className="mt-2 text-muted">لطفاً دوباره تلاش کنید. اگر مشکل ادامه داشت با پشتیبانی تماس بگیرید.</p>
      {error.digest && (
        <p className="mt-2 text-xs text-muted" dir="ltr">
          ref: {error.digest}
        </p>
      )}
      <Button onClick={reset} className="mt-6">
        تلاش دوباره
      </Button>
    </div>
  );
}
