"use client";

import { type FC, type ReactNode, useCallback, useId, useState } from "react";
import Image from "next/image";
import styles from "./BaseProtocolHeader.module.css";
import { ArrowTopRightOnSquareIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import {
  MetricColors,
  formatApyValue,
  formatMetricValue,
  getApyColorClass,
  getValueColorClass,
} from "~~/utils/protocolMetrics";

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

/** Resolve metric color + formatted value */
function resolveMetric(metric: HeaderMetric, hasPositions: boolean) {
  if (!Number.isFinite(metric.value) && metric.type !== "custom")
    return { colorClass: MetricColors.MUTED, formattedValue: "—" };
  const colorClass =
    metric.type === "apy"
      ? getApyColorClass(hasPositions, metric.value)
      : metric.type === "currency"
        ? getValueColorClass(hasPositions, metric.value ?? 0)
        : hasPositions
          ? "text-base-content"
          : MetricColors.MUTED;

  const formattedValue =
    metric.type === "apy"
      ? formatApyValue(hasPositions, metric.value)
      : metric.type === "currency"
        ? formatMetricValue(hasPositions, metric.value ?? 0)
        : hasPositions
          ? String(metric.value ?? "\u2014")
          : "\u2014";

  return { colorClass, formattedValue };
}

function HeaderStat({ metric, hasPositions }: { metric: HeaderMetric; hasPositions: boolean }) {
  const { colorClass, formattedValue } = resolveMetric(metric, hasPositions);
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-tight text-base-content/75">
        {metric.mobileLabel ? (
          <>
            <span className="sm:hidden">{metric.mobileLabel}</span>
            <span className="hidden sm:inline">{metric.label}</span>
          </>
        ) : (
          metric.label
        )}
      </dt>
      <dd className="mt-1 text-sm font-semibold tabular-nums leading-tight">
        {metric.customRender ? metric.customRender(hasPositions) : <span className={colorClass}>{formattedValue}</span>}
      </dd>
    </div>
  );
}

const stopPropagation = (event: React.MouseEvent) => event.stopPropagation();

export const BaseProtocolHeader: FC<BaseProtocolHeaderProps> = ({
  protocolName,
  protocolIcon,
  iconAlt,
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = useId();
  // Lending protocols lead with net value. LPs lead with the value of their liquidity.
  const primary = metrics[0]?.type === "currency" ? metrics[0] : undefined;
  const secondary = primary ? metrics.slice(1) : metrics;
  const hasPrimary = hasPositions && Number.isFinite(primary?.value);
  const hasDetails = hasPositions && secondary.length > 0;
  const toggleDetails = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setDetailsOpen(open => !open);
  }, []);
  const showMarketsPanel = isMarketsOpen && !isCollapsed;
  const toggleMarkets = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (isCollapsed && isMarketsOpen) onToggleCollapsed();
      else onToggleMarkets(event);
    },
    [isCollapsed, isMarketsOpen, onToggleCollapsed, onToggleMarkets],
  );

  return (
    <div
      className={`${styles.frame} cursor-pointer border-y border-base-content/10 bg-base-200/50 text-base-content ${className}`}
      onClick={onToggleCollapsed}
    >
      <div className={styles.layout}>
        <h3 className={`${styles.identity} flex min-w-0 items-center gap-2.5 text-base font-semibold leading-tight`}>
          <Image
            src={protocolIcon}
            alt={iconAlt ?? ""}
            width={28}
            height={28}
            className="size-7 shrink-0 object-contain"
            onError={handleImageError}
          />
          {protocolUrl ? (
            <a
              href={protocolUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={stopPropagation}
              className="inline-flex min-w-0 items-center gap-1.5 hover:text-primary focus-visible:outline"
            >
              {protocolName}
              <ArrowTopRightOnSquareIcon className="size-3 shrink-0 text-base-content/60" aria-hidden="true" />
            </a>
          ) : (
            protocolName
          )}
        </h3>
        <div className={`${styles.controls} flex items-center justify-end gap-1`}>
          {headerExtra && <div onClick={stopPropagation}>{headerExtra}</div>}
          {showMarkets && (
            <button
              type="button"
              onClick={toggleMarkets}
              aria-expanded={showMarketsPanel}
              className="inline-flex min-h-9 items-center gap-1 rounded px-2 text-sm font-medium text-base-content/80 hover:bg-base-300 focus-visible:outline"
            >
              Markets
              <ChevronDownIcon aria-hidden="true" className={`size-3.5 ${showMarketsPanel ? "rotate-180" : ""}`} />
            </button>
          )}
          <button
            type="button"
            aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${protocolName} positions`}
            aria-expanded={!isCollapsed}
            className="grid size-9 shrink-0 place-items-center rounded text-base-content/80 hover:bg-base-300 focus-visible:outline"
          >
            <ChevronDownIcon
              aria-hidden="true"
              className={`size-4 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
            />
          </button>
        </div>
        <div className={styles.overview} data-reported={hasPrimary || hasDetails} data-has-primary={Boolean(primary)}>
          {primary && (
            <dl className={styles.primary} data-reported={hasPrimary}>
              <HeaderStat metric={primary} hasPositions={hasPositions} />
            </dl>
          )}
          {hasDetails && (
            <button
              type="button"
              className={styles.detailsToggle}
              onClick={toggleDetails}
              aria-expanded={detailsOpen}
              aria-controls={detailsId}
            >
              Protocol details
              <ChevronDownIcon className={`size-3 ${detailsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
          )}
          {secondary.length > 0 && (
            <dl id={detailsId} className={styles.secondary} data-open={hasDetails && detailsOpen}>
              {secondary.map(metric => (
                <HeaderStat key={metric.label} metric={metric} hasPositions={hasPositions} />
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
};
