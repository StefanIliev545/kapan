import Image from "next/image";
import Link from "next/link";
import { PortfolioLink } from "~~/components/home/PortfolioLink";

export function LandingHeader() {
  return (
    <header className="border-b border-base-content/10 bg-base-100 px-4 sm:px-8">
      <a href="#main-content" className="sr-only z-50 rounded bg-base-content p-3 text-base-100 focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <nav aria-label="Main navigation" className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-2 py-2">
        <Link href="/" aria-label="Kapan Finance home" className="flex items-center gap-2">
          <Image alt="" width={32} height={32} src="/seal-logo.png" />
          <span className="hidden text-sm font-bold uppercase tracking-wider min-[420px]:inline">Kapan</span>
        </Link>
        <div className="flex items-center gap-3 text-sm sm:gap-6">
          <Link className="py-2 hover:underline" href="/rates">Rates</Link>
          <Link className="py-2 hover:underline" href="/info">Guide</Link>
          <Link className="py-2 hover:underline" href="/about">About</Link>
          <PortfolioLink location="Landing Header" className="rounded-lg border border-base-content/25 px-3 py-2 font-semibold hover:border-base-content">
            Open app
          </PortfolioLink>
        </div>
      </nav>
    </header>
  );
}
