/**
 * Which routes use the redesigned app theme (`kapan-app`) and which keep the landing theme (`kapan`).
 * See docs/redesign/HANDOFF.md ("Keep the landing page safe").
 *
 * The theme is set on <html> so that dialogs and popovers rendered in a portal get it too:
 *  - before first paint by the inline script in app/layout.tsx (APP_THEME_INLINE_SCRIPT)
 *  - on client navigation by KapanThemeSync in components/ThemeProvider.tsx
 *
 * TODO: add /rates, /info, /about, /contracts, /blog, /license and /privacy here as each page is
 * rebuilt from docs/redesign/screens.
 */
export const APP_THEME = "kapan-app";
export const LANDING_THEME = "kapan";

/** Route prefixes that belong to the app itself. Keep in sync with `isAppExperience` users. */
export const APP_THEME_PATH_PREFIXES = ["/app", "/markets", "/orders"] as const;

const matchesPrefix = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** True for the app's own pages, including everything served on the `app.` subdomain. */
export function isAppExperience(pathname: string, hostname?: string | null): boolean {
  if (hostname?.startsWith("app.")) return true;
  return APP_THEME_PATH_PREFIXES.some(prefix => matchesPrefix(pathname, prefix));
}

/** Put the right theme on <html>. Safe to call repeatedly. */
export function applyThemeToDocument(isApp: boolean): void {
  const html = document.documentElement;
  html.setAttribute("data-theme", isApp ? APP_THEME : LANDING_THEME);
  html.classList.toggle(APP_THEME, isApp);
  html.classList.add("dark");
  html.classList.remove("light");
}

/**
 * The same decision as `isAppExperience` + `applyThemeToDocument`, as a string for the blocking
 * <script> in the root layout, so the first paint already has the right colours.
 */
export const APP_THEME_INLINE_SCRIPT = `(function(){try{var p=location.pathname,h=location.hostname,a=${JSON.stringify(
  APP_THEME_PATH_PREFIXES,
)},app=h.indexOf("app.")===0;for(var i=0;i<a.length&&!app;i++){app=p===a[i]||p.indexOf(a[i]+"/")===0}var d=document.documentElement;d.classList.add("dark");d.setAttribute("data-theme",app?"${APP_THEME}":"${LANDING_THEME}");if(app){d.classList.add("${APP_THEME}")}}catch(e){}})();`;
