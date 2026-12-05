"use client";

import { type ReactNode, useCallback } from "react";
import { track } from "~~/utils/analytics";
import { useAppUrl } from "~~/hooks/common/useAppUrl";

interface PortfolioLinkProps {
  location: string;
  className?: string;
  children: ReactNode;
}

export function PortfolioLink({ location, className, children }: PortfolioLinkProps) {
  const href = useAppUrl();
  const handleClick = useCallback(() => track("To App conversion", { button: location }), [location]);
  return (
    <a className={className} href={href} onClick={handleClick}>
      {children}
    </a>
  );
}

function trackMarketEntry() {
  track("Explore markets", { button: "Landing Hero" });
}

export function CompareMarketsLink({ className }: { className: string }) {
  return (
    <a className={className} href="/markets" onClick={trackMarketEntry}>
      Compare markets
    </a>
  );
}
