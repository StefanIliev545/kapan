"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAV_LINKS, isAppNavLinkActive } from "./appNavLinks";
import { useAppChrome } from "~~/contexts/AppChromeContext";

/**
 * Phone navigation: Positions, Markets and Orders in a bar pinned to the bottom of the window.
 * Shown under 760px only; from there up the same links sit in AppHeader.
 * Pages need bottom padding to clear it: see the `pb-28 tablet:pb-0` on <main> in
 * ScaffoldEthAppWithProviders.tsx.
 */
export const AppBottomNav = () => {
  const pathname = usePathname() ?? "";
  const { activeOrdersCount } = useAppChrome();

  return (
    <nav
      aria-label="Main"
      className="bg-k-card tablet:hidden fixed inset-x-4 bottom-4 z-40 grid grid-cols-3 rounded-[32px] p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
    >
      {APP_NAV_LINKS.map(({ label, href, icon }) => {
        const active = isAppNavLinkActive(pathname, href);
        const count = href === "/orders" ? activeOrdersCount : 0;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex h-[50px] items-center justify-center gap-2 rounded-[26px] transition-colors duration-150 ${
              active ? "bg-k-raised text-k-text font-semibold" : "text-k-muted hover:text-k-text"
            }`}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke={active ? "var(--k-accent)" : "currentColor"}
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="flex-none"
            >
              {icon}
            </svg>
            {label}
            {count > 0 && <span className="text-k-text">{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
};
