// Runs before first paint so the page never flashes the wrong theme.
// Stored choice ("light" | "dark") wins; otherwise the OS/browser preference is used.
export const THEME_STORAGE_KEY = "rs-theme";

const code = `(function(){try{var k='${THEME_STORAGE_KEY}',t=null;try{t=localStorage.getItem(k)}catch(e){}var p=(t==='light'||t==='dark')?t:'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.setAttribute('data-theme',d?'dark':'light');e.setAttribute('data-theme-pref',p);}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
