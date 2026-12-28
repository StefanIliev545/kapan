"use client";

import { FC, ReactNode } from "react";
import Image from "next/image";
import { ArrowUpRightIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { formatUsdExact } from "~~/utils/formatNumber";
import { formatApyValue } from "~~/utils/protocolMetrics";

// Static image error handler
const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  (e.target as HTMLImageElement).src = "/logos/default.svg";
};

/**
 * Configuration for a metric displayed in the protocol header
 */
export interface HeaderMetric {
  /** Label shown above the value */
  label: string;
  /** Short label for mobile (optional, defaults to label) */
  mobileLabel?: string;
  /** The metric value */
  value: number | null;
  /** Type of metric - determines formatting and coloring */
  type: "currency" | "apy" | "custom";
  /** Custom render function for complex displays (e.g., HealthStatus) */
  customRender?: (hasData: boolean) => ReactNode;
}

/**
 * Props for BaseProtocolHeader component
 */
export interface BaseProtocolHeaderProps {
  /** Protocol display name */
  protocolName: string;
  /** Path to protocol icon */
  protocolIcon: string;
  /** Alt text for icon */
  iconAlt?: string;
  /** URL to the protocol's dapp (makes name clickable) */
  protocolUrl?: string;

  /** Whether the header is collapsed */
  isCollapsed: boolean;
  /** Whether the markets section is open */
  isMarketsOpen: boolean;
  /** Callback when header is clicked to toggle collapse */
  onToggleCollapsed: () => void;
  /** Callback when markets button is clicked */
  onToggleMarkets: (e: React.MouseEvent) => void;
  /** Whether to show the Markets toggle button (default true). Set false for view-only
   *  protocols that have no markets/pools browser (e.g. Uniswap LP positions). */
  showMarkets?: boolean;

  /** Whether user has positions (affects metric display) */
  hasPositions: boolean;

  /** Array of metrics to display (exactly 4 recommended for alignment across protocols) */
  metrics: HeaderMetric[];

  /** Optional extra content to render in the header (e.g., E-Mode toggle) */
  headerExtra?: ReactNode;

  /** Optional custom class for the outer container */
  className?: string;
}

/** Names changed on purpose in the redesign; callers still pass the old labels */
const LABELS: Record<string, string> = { "30D Yield": "30-day yield" };

/**
 * Value of a metric as text. Unknown is a dash, never a default (HANDOFF.md, rule 2).
 * Nothing is coloured here: a negative balance or APY is a fact, not a warning. Risk colour is
 * for "closer to liquidation", which callers draw themselves through `customRender`.
 */
function formatMetric(metric: HeaderMetric, hasPositions: boolean): string {
  if (!hasPositions || metric.value == null) return "\u2014";
  if (metric.type === "currency") return formatUsdExact(metric.value);
  if (metric.type === "apy") return formatApyValue(true, metric.value).replace("-", "\u2212");
  return String(metric.value);
}

const Metric: FC<{ metric: HeaderMetric; hasPositions: boolean }> = ({ metric, hasPositions }) => (
  <div className="min-w-0">
    <dt className="text-k-muted whitespace-nowrap text-sm">{LABELS[metric.label] ?? metric.label}</dt>
    <dd className={`m-0 whitespace-nowrap text-[17px] ${hasPositions ? "text-k-text" : "text-k-muted"}`}>
      {metric.customRender ? metric.customRender(hasPositions) : formatMetric(metric, hasPositions)}
    </dd>
  </div>
);

/**
 * Header of a protocol section, shared by every EVM protocol view
 * (docs/redesign/screens/positions.html, "ProtocolHeader" in HANDOFF.md).
 *
 * It sits on the page, not in a card: logo and name on the left; balance, 30-day yield, net APY
 * and positions or LTV; then the protocol's extras (E-Mode), the Markets button and collapse.
 * It wraps on narrow windows. Clicking anywhere on it still collapses the section.
 */
export const BaseProtocolHeader: FC<BaseProtocolHeaderProps> = ({
  protocolName,
  protocolIcon,
  protocolUrl,
  isCollapsed,
  isMarketsOpen,
  onToggleCollapsed,
  onToggleMarkets,
  showMarkets = true,
  hasPositions,
  metrics,
  headerExtra,
  className = "",
}) => {
  return (
    <div
      className={`flex cursor-pointer flex-wrap items-center gap-x-8 gap-y-3 px-1 py-2 ${className}`}
      onClick={onToggleCollapsed}
    >
      <h2 className="font-display text-k-text m-0 mr-auto flex min-w-0 items-center gap-3 text-[22px] font-medium leading-tight">
        <Image
          src={protocolIcon}
          alt=""
          width={30}
          height={30}
          className="size-[30px] flex-none object-contain"
          onError={handleImageError}
        />
        {protocolUrl ? (
          <a
            href={protocolUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white flex min-w-0 items-center gap-1.5"
            onClick={e => e.stopPropagation()}
          >
            <span className="truncate">{protocolName}</span>
            <ArrowUpRightIcon aria-hidden="true" className="text-k-muted size-3.5 flex-none" />
            <span className="sr-only">(opens the protocol app)</span>
          </a>
        ) : (
          <span className="truncate">{protocolName}</span>
        )}
      </h2>

      {metrics.length > 0 && (
        <dl className="m-0 flex flex-wrap gap-x-8 gap-y-2">
          {metrics.slice(0, 4).map((metric, idx) => (
            <Metric key={idx} metric={metric} hasPositions={hasPositions} />
          ))}
        </dl>
      )}

      <div className="flex items-center gap-2">
        {headerExtra && <div onClick={e => e.stopPropagation()}>{headerExtra}</div>}
        {showMarkets && (
          <button
            type="button"
            aria-expanded={isMarketsOpen}
            onClick={onToggleMarkets}
            className="bg-k-raised text-k-text hover:bg-k-segment flex h-11 items-center gap-2 rounded-[22px] px-4 transition-colors duration-150"
          >
            Markets
            <ChevronDownIcon
              aria-hidden="true"
              className={`text-k-muted size-4 transition-transform duration-150 ${isMarketsOpen ? "rotate-180" : ""}`}
            />
          </button>
        )}
        <button
          type="button"
          aria-expanded={!isCollapsed}
          aria-label={`${isCollapsed ? "Show" : "Hide"} ${protocolName}`}
          className="hover:bg-k-raised flex size-11 items-center justify-center rounded-full transition-colors duration-150"
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={`text-k-muted size-5 transition-transform duration-150 ${isCollapsed ? "-rotate-90" : ""}`}
          />
        </button>
      </div>
    </div>
  );
};
