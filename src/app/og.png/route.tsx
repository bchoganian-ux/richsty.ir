import { ImageResponse } from "next/og";

// Default Open Graph image (1200×630): brand wordmark only. Latin text, because the OG renderer does not shape
// Persian script correctly; page titles are carried by og:title. Fixed brand colours (an image, not a themed component).
export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #0c0c0e 0%, #2a2118 100%)", color: "#f5efe6" }}>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 18 }}>RICH STYLE</div>
        <div style={{ marginTop: 24, width: 220, height: 4, background: "#c99a6b" }} />
        <div style={{ marginTop: 28, fontSize: 36, letterSpacing: 8, color: "#c99a6b" }}>HAIR · BEAUTY · SALON</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
