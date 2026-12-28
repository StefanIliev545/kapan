"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletButton } from "~~/components/common/WalletButton";
import { APP_NAV_LINKS, isAppNavLinkActive } from "~~/components/common/appNavLinks";
import { useAppChrome } from "~~/contexts/AppChromeContext";

/**
 * Header of the redesigned app (docs/redesign/screens/positions.html).
 *
 * One responsive header, no separate mobile one:
 *  - under 760px: seal, network, wallet. Navigation moves to AppBottomNav.
 *  - 760px and up: seal + name, Positions / Markets / Orders, network, wallet. It wraps when tight.
 *  - 1600px and up: sticky, with a hairline under it.
 *
 * The network switcher is drawn into `networkSlot` by the page (see contexts/AppChromeContext.tsx).
 */
export const AppHeader = () => {
  const pathname = usePathname() ?? "";
  const { setNetworkSlot, activeOrdersCount } = useAppChrome();

  return (
    <header className="bg-k-bg wide:sticky wide:top-0 wide:border-b wide:border-k-line-soft wide:py-4 tablet:gap-x-5 tablet:py-[18px] z-30 flex flex-wrap items-center gap-x-2.5 gap-y-3 px-[var(--k-gutter)] py-3">
      <Link href="/" aria-label="Kapan home" className="font-display text-k-text flex flex-none items-center gap-2.5 text-[22px] font-semibold">
        <Image
          src="/kapan-seal.png"
          alt=""
          width={40}
          height={40}
          priority
          className="tablet:size-10 size-[38px] flex-none object-contain"
        />
        <span className="tablet:inline hidden">Kapan</span>
      </Link>

      <nav aria-label="Main" className="bg-k-card tablet:flex mr-auto hidden rounded-[26px] p-1">
        {APP_NAV_LINKS.map(({ label, href }) => {
          const active = isAppNavLinkActive(pathname, href);
          const count = href === "/orders" ? activeOrdersCount : 0;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 items-center rounded-[22px] px-5 transition-colors duration-150 ${
                active ? "bg-k-raised text-k-text font-semibold" : "text-k-muted hover:text-k-text"
              }`}
            >
              {label}
              {count > 0 && <span className="text-k-text ml-2">{count}</span>}
            </Link>
          );
        })}
      </nav>

      {/* The page's NetworkFilter portals in here. Empty on pages without a network choice. */}
      <div ref={setNetworkSlot} className="flex min-w-0 items-center empty:hidden" />

      <div className="tablet:ml-0 ml-auto flex flex-none items-center">
        <WalletButton variant="auto" />
      </div>
    </header>
  );
};
