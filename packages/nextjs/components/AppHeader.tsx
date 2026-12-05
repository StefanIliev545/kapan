"use client";

import { useCallback, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bars3Icon } from "@heroicons/react/24/outline";
import { WalletButton } from "./common/WalletButton";
import { useOutsideClick } from "~~/hooks/common/useOutsideClick";

const destinations = [
  { href: "/app", label: "Positions" },
  { href: "/markets", label: "Markets" },
  { href: "/orders", label: "Orders" },
] as const;

export function AppHeader({ activity }: { activity?: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useOutsideClick(navRef, closeMenu);
  const closeOnBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
  };
  const closeOnEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && menuOpen) {
      closeMenu();
      menuButton.current?.focus();
    }
  };
  const toggleMenu = () => setMenuOpen(open => !open);

  return (
    <header className="sticky top-0 z-30 border-b border-base-content/10 bg-base-100">
      <a href="#main-content" className="sr-only z-50 rounded bg-base-content p-3 text-base-100 focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <div className="relative mx-auto flex min-h-12 w-full max-w-[76rem] items-center gap-1 px-2 min-[360px]:gap-2 min-[360px]:px-3 sm:min-h-14 sm:gap-4 sm:px-6">
        <nav
          ref={navRef}
          aria-label="Workspace navigation"
          className="relative flex shrink-0 items-center sm:mr-auto"
          onBlur={closeOnBlur}
          onKeyDown={closeOnEscape}
        >
          <button
            type="button"
            ref={menuButton}
            aria-label="Workspace menu"
            aria-expanded={menuOpen}
            aria-controls="workspace-destinations"
            onClick={toggleMenu}
            className="inline-flex size-10 items-center justify-center rounded text-base-content/80 hover:bg-base-200 sm:hidden"
          >
            <Bars3Icon className="size-5" aria-hidden="true" />
          </button>
          <div
            id="workspace-destinations"
            className={`${menuOpen ? "flex" : "hidden"} absolute left-0 top-full z-40 mt-1 w-44 flex-col rounded-lg border border-base-300 bg-base-100 p-1 shadow-lg sm:static sm:mt-0 sm:flex sm:w-auto sm:flex-row sm:gap-1 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none`}
          >
            {destinations.map(({ href, label }) => {
              const active = pathname === href || pathname.startsWith(href + "/");
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={closeMenu}
                  className={`inline-flex min-h-10 items-center rounded px-3 text-sm font-medium ${active ? "bg-base-200 text-base-content" : "text-base-content/75 hover:bg-base-200"}`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
        <Link aria-label="Kapan Finance home" href="/" className="mr-auto flex shrink-0 items-center gap-1.5 sm:order-first sm:mr-0 sm:gap-2">
          <Image alt="" width={32} height={32} src="/seal-logo.png" className="size-7 sm:size-8" />
          <span className="text-sm font-bold uppercase tracking-wider">Kapan</span>
        </Link>
        {activity}
        <WalletButton variant={(pathname === "/orders" || pathname.startsWith("/orders/")) ? "evm" : "auto"} />
      </div>
    </header>
  );
}
