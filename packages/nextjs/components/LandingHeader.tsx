import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { PortfolioLink } from "~~/components/home/PortfolioLink";

export function LandingHeader() {
  return (
    <header className="relative z-10 bg-base-100 px-4 sm:px-8">
      <a href="#main-content" className="sr-only z-50 rounded bg-base-content p-3 text-base-100 focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <nav aria-label="Main navigation" className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2">
        <Link href="/" aria-label="Kapan Finance home" className="group flex items-center gap-3">
          <Image alt="" width={32} height={32} src="/seal-logo.png" priority />
          <span className="hidden text-sm font-bold uppercase tracking-wider text-base-content/70 group-hover:text-base-content sm:inline md:text-base">Kapan</span>
        </Link>
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-base-content/70 sm:gap-5 sm:text-xs">
          <Link className="py-3 hover:text-base-content" href="/rates">Rates</Link>
          <Link className="py-3 hover:text-base-content" href="/info">Guide</Link>
          <Link className="py-3 hover:text-base-content" href="/about">About</Link>
          <PortfolioLink location="Landing Header" className="flex items-center gap-2 rounded-lg border border-base-content/20 bg-base-content/10 px-3 py-2.5 text-base-content hover:bg-base-content/20 sm:px-4">
            Open app <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </PortfolioLink>
        </div>
      </nav>
    </header>
  );
}
