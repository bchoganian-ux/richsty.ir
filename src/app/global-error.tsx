"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "4rem 1rem" }}>
        <h1>مشکلی پیش آمد</h1>
        <button onClick={reset} style={{ marginTop: "1rem", padding: "0.5rem 1.5rem" }}>
          تلاش دوباره
        </button>
      </body>
    </html>
  );
}
