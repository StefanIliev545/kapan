import type { ReactNode } from "react";

/** The app's three destinations. Shared by AppHeader (760px and up) and AppBottomNav (phones). */
export interface AppNavLink {
  label: string;
  href: string;
  /** 24x24 stroke path, drawn in the phone bar */
  icon: ReactNode;
}

export const APP_NAV_LINKS: AppNavLink[] = [
  { label: "Positions", href: "/app", icon: <path d="M12 4 3 9l9 5 9-5zM3 14l9 5 9-5" /> },
  { label: "Markets", href: "/markets", icon: <path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-7" /> },
  { label: "Orders", href: "/orders", icon: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /> },
];

/**
 * Which link is current. On the `app.` subdomain "/" is rewritten to /app (next.config.js) while
 * usePathname() still reports "/", so "/" counts as Positions.
 */
export function isAppNavLinkActive(pathname: string, href: string): boolean {
  if (pathname === href || pathname.startsWith(`${href}/`)) return true;
  return href === "/app" && pathname === "/";
}
