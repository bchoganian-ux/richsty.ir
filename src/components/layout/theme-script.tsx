import { headers } from "next/headers";
import { THEME_STORAGE_KEY } from "./theme-key";

// Runs before first paint so the page never flashes the wrong theme.
// Stored choice ("light" | "dark") wins; otherwise the OS/browser preference is used.
// Carries the per-request CSP nonce set by src/proxy.ts (inline scripts without it are blocked).

const code = `(function(){try{var k='${THEME_STORAGE_KEY}',t=null;try{t=localStorage.getItem(k)}catch(e){}var p=(t==='light'||t==='dark')?t:'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.setAttribute('data-theme',d?'dark':'light');e.setAttribute('data-theme-pref',p);}catch(e){}})();`;

export async function ThemeScript() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: code }} />;
}
