"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletButton } from "./common/WalletButton";

const destinations = [
  { href: "/app", label: "Positions" },
  { href: "/markets", label: "Markets" },
  { href: "/orders", label: "Orders" },
] as const;

export function AppHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-base-content/10 bg-base-100">
      <a href="#main-content" className="sr-only z-50 rounded bg-base-content p-3 text-base-100 focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 sm:px-6">
        <Link aria-label="Kapan Finance home" href="/" className="flex items-center gap-2">
          <Image alt="" width={32} height={32} src="/seal-logo.png" />
          <span className="hidden text-sm font-bold uppercase tracking-wider sm:inline">Kapan</span>
        </Link>
        <nav aria-label="Workspace navigation" className="order-last flex w-full gap-1 sm:order-none sm:mr-auto sm:w-auto">
          {destinations.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`rounded px-3 py-2 text-sm font-medium ${active ? "bg-base-200 text-base-content" : "text-base-content/75 hover:bg-base-200"}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <WalletButton />
      </div>
    </header>
  );
}
