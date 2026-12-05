"use client";

import { FC, ReactNode, useCallback } from "react";
import Image from "next/image";
import clsx from "clsx";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { FiatBalance } from "../FiatBalance";
import { SegmentedActionBar, SegmentedAction } from "./SegmentedActionBar";
import { PositionInfoDropdown } from "./PositionInfoDropdown";
import { useToggle } from "~~/hooks/useModal";
import { useWalletConnection } from "~~/hooks/useWalletConnection";
import formatPercentage from "~~/utils/formatPercentage";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import { isPTToken } from "~~/hooks/usePendlePTYields";
import { PharosGradeBadge } from "./PharosGradeBadge";
import { TokenSymbolDisplay } from "./TokenSymbolDisplay";

// Static handler for stopPropagation - extracted to module level to avoid recreation
const stopPropagation = (e: React.MouseEvent) => e.stopPropagation();

// ====================
// Sub-components to reduce duplication
// ====================

/** Expand/collapse indicator chevron - shared between mobile and desktop layouts */
type ExpandIndicatorProps = {
  isExpanded: boolean;
  /** Container size variant */
  size?: "sm" | "md";
};

const ExpandIndicator: FC<ExpandIndicatorProps> = ({ isExpanded, size = "md" }) => {
  const sizeClasses = size === "sm"
    ? { container: "size-5", icon: "size-3" }
    : { container: "size-6", icon: "size-3.5" };

  return (
    <div
      className={clsx(
        "flex items-center justify-center rounded-lg transition-all duration-200",
        sizeClasses.container,
        isExpanded
          ? "bg-primary/20 ring-primary/30 ring-1"
          : "bg-base-300/30"
      )}
    >
      {isExpanded ? (
        <ChevronUpIcon className={clsx("text-primary", sizeClasses.icon)} />
      ) : (
        <ChevronDownIcon className={clsx("text-base-content/50", sizeClasses.icon)} />
      )}
    </div>
  );
};

/** Balance display with FiatBalance - shared between mobile and desktop */
type BalanceDisplayProps = {
  tokenAddress: string;
  tokenBalance: bigint;
  tokenPrice?: bigint;
  tokenDecimals?: number;
  tokenSymbol: string;
  isNegative?: boolean;
  className?: string;
  showNoBalanceLabel?: boolean;
  noBalanceText?: string;
  /** Compact styling for mobile */
  compact?: boolean;
};

const BalanceDisplay: FC<BalanceDisplayProps> = ({
  tokenAddress,
  tokenBalance,
  tokenPrice,
  tokenDecimals,
  tokenSymbol,
  isNegative = false,
  className,
  showNoBalanceLabel = false,
  noBalanceText = "No balance",
  compact = false,
}) => {
  if (showNoBalanceLabel) {
    return <span className="text-base-content/50">{compact ? "\u2014" : noBalanceText}</span>;
  }

  return (
    <FiatBalance
      tokenAddress={tokenAddress}
      rawValue={typeof tokenBalance === "bigint" ? tokenBalance : BigInt(tokenBalance || 0)}
      price={tokenPrice}
      decimals={tokenDecimals}
      tokenSymbol={tokenSymbol}
      isNegative={isNegative}
      className={className ?? (isNegative ? "text-error" : "text-success")}
    />
  );
};

// Base stat column definition
export type StatColumn = {
  key: string;
  label: string;
  mobileLabel?: string;
  content: ReactNode;
  mobileContent?: ReactNode;
  hasBorder?: boolean;
  hideOnMobile?: boolean;
  hideOnNarrowMobile?: boolean; // Hide below min-[400px]
};

// Common position props shared by both Supply and Borrow positions
export interface BasePositionProps {
  // Token info
  icon: string;
  name: string;
  tokenAddress: string;
  tokenPrice?: bigint;
  tokenDecimals?: number;
  tokenBalance: bigint;

  // Protocol info
  protocolName: string;
  networkType: "evm" | "starknet";
  currentRate: number;
  rateUnavailable?: boolean;

  // Position type for display purposes
  positionType: "supply" | "borrow";
  rateLabel?: string; // "APY" for supply, "APR" for borrow

  // UI customization
  containerClassName?: string;
  hideBalanceColumn?: boolean;
  /** Skip the APY/APR + 30D-yield columns (e.g. Uniswap LP — yield is fees, shown via extraStats). */
  hideRateColumns?: boolean;
  subtitle?: ReactNode;
  infoButton?: ReactNode;
  afterInfoContent?: ReactNode;
  renderName?: (name: string) => ReactNode;
  showInfoDropdown?: boolean;
  showExpandIndicator?: boolean;
  defaultExpanded?: boolean;
  suppressDisabledMessage?: boolean;

  // Actions
  actionsDisabled?: boolean;
  actionsDisabledReason?: string;
  extraActions?: ReactNode;

  // Controlled expansion
  controlledExpanded?: boolean;
  onToggleExpanded?: () => void;

  // Action bar configuration
  actions: SegmentedAction[];

  // Deprecated: was used for optimal rate column, kept for backwards compat
  optimalRateOverride?: { protocol: string; rate: number };

  // Extra stat columns (beyond Balance, APY/APR, 30D Yield)
  extraStats?: Array<{
    label: string;
    value: ReactNode;
  }>;

  // Balance display customization
  balanceClassName?: string;
  isNegativeBalance?: boolean;
  showNoBalanceLabel?: boolean;
  noBalanceText?: string;

  // Additional content before action bar
  beforeActionsContent?: ReactNode;

  // Quick action button in header (e.g., "Move" badge for borrow)
  headerQuickAction?: ReactNode;

  // ADL protection status - lights up left border when active (for supply/collateral)
  adlActive?: boolean;
  // ADL protected status - lights up right border when debt is protected (for borrow)
  adlProtected?: boolean;
}


/**
 * Format a USD price for display under the token symbol. 3 decimals across the board so
 * sub-dollar tokens (alUSD discount, stablecoin de-pegs) read precisely without forcing
 * users to mentally extrapolate from `$0.97`. K/M abbreviation kicks in above $1k so prices
 * like $2.4k WETH stay compact instead of bloating to `$2,400.000`.
 */
function formatPriceForSubtitle(priceUsd: number): string | null {
  if (!isFinite(priceUsd) || priceUsd <= 0) return null;
  if (priceUsd >= 1_000_000) return `$${(priceUsd / 1_000_000).toFixed(3)}M`;
  if (priceUsd >= 1_000) return `$${(priceUsd / 1_000).toFixed(3)}K`;
  if (priceUsd >= 0.001) return `$${priceUsd.toFixed(3)}`;
  if (priceUsd >= 0.0000001) return `$${priceUsd.toFixed(7)}`; // micro-caps
  return `<$0.0000001`;
}

/** Token name display - handles renderName, PT tokens, and fallback. Shared by mobile/desktop. */
const TokenNameContent: FC<{
  name: string;
  /** Contract address — lets the Pharos grade badge match exactly (duplicate tickers) */
  tokenAddress?: string;
  renderName?: (name: string) => ReactNode;
  subtitle?: ReactNode;
  /** USD price (already converted from raw 1e8). When set and no `subtitle` is provided,
   *  shown under the token symbol so users can read prices at a glance from any position
   *  row. PT tokens skip this — their second row is the maturity date. */
  priceUsd?: number;
  variant: "mobile" | "desktop";
}> = ({ name, tokenAddress, renderName: renderNameFn, subtitle, priceUsd, variant }) => {
  if (renderNameFn) {
    return variant === "desktop" ? <>{renderNameFn(name)}</> : <>{renderNameFn(name)}</>;
  }
  if (isPTToken(name)) {
    // Desktop uses the stacked (two-line) PT display — pin the badge to the
    // symbol line instead of centering it across both lines.
    return variant === "desktop" ? (
      <span className="inline-flex items-start gap-1.5">
        <TokenSymbolDisplay symbol={name} size="sm" variant="stacked" />
        <PharosGradeBadge symbol={name} className="mt-[3px]" />
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5">
        <TokenSymbolDisplay symbol={name} size="xs" />
        <PharosGradeBadge symbol={name} />
      </span>
    );
  }
  // Price subtitle takes priority over an explicit subtitle prop only when one isn't passed.
  // Callers that already pass a subtitle (rare today) still win — we don't clobber them.
  const priceLabel = subtitle ? null : formatPriceForSubtitle(priceUsd ?? 0);
  if (variant === "desktop") {
    return (
      <>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-base font-bold leading-tight tracking-tight" title={name}>{name}</span>
          <PharosGradeBadge symbol={name} address={tokenAddress} />
        </span>
        {subtitle ? (
          <span className="text-base-content/70 truncate text-[10px] uppercase leading-tight tracking-wider">{subtitle}</span>
        ) : priceLabel ? (
          <span className="text-base-content/50 truncate font-mono text-[10px] tabular-nums leading-tight">{priceLabel}</span>
        ) : null}
      </>
    );
  }
  // Mobile: stacked name + tiny price. Skip when no price (preserves the existing behavior).
  return priceLabel ? (
    <span className="flex flex-col leading-tight">
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate">{name}</span>
        <PharosGradeBadge symbol={name} address={tokenAddress} />
      </span>
      <span className="text-base-content/50 font-mono text-[9px] tabular-nums">{priceLabel}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1">
      {name}
      <PharosGradeBadge symbol={name} address={tokenAddress} />
    </span>
  );
};


/** Build the stat columns array for the desktop layout grid. */
function buildStatColumns(opts: {
  hideBalanceColumn: boolean;
  balanceProps: {
    tokenAddress: string;
    tokenBalance: bigint;
    tokenPrice?: bigint;
    tokenDecimals?: number;
    tokenSymbol: string;
    isNegative: boolean;
    className?: string;
    showNoBalanceLabel: boolean;
    noBalanceText: string;
  };
  rateLabel: string;
  currentRate: number;
  rateUnavailable?: boolean;
  /** 30-day projected yield in USD */
  yield30dUsd: number;
  /** 30-day projected yield in raw token units */
  yield30dRaw: number;
  /** Token symbol for the raw yield tooltip */
  tokenName: string;
  /** Whether this is a borrow/cost position (yield is negative) */
  isNegative: boolean;
  /** Skip the rate (APY/APR) + 30D-yield columns — for positions where they don't apply
   *  (e.g. Uniswap LP, whose yield is fees, surfaced via extraStats instead). */
  hideRateColumns: boolean;
  extraStats: Array<{ label: string; value: ReactNode }>;
}): Array<{ key: string; content: ReactNode; hasBorder?: boolean }> {
  const columns: Array<{ key: string; content: ReactNode; hasBorder?: boolean }> = [];

  if (!opts.hideBalanceColumn) {
    columns.push({
      key: "balance",
      hasBorder: true,
      content: (
        <>
          <div className="text-base-content/70 mb-0.5 text-[10px] font-medium uppercase tracking-widest">Balance</div>
          <div className="font-mono text-xs font-semibold tabular-nums">
            <BalanceDisplay {...opts.balanceProps} />
          </div>
        </>
      ),
    });
  }

  if (!opts.hideRateColumns) {
    columns.push({
      key: "rate",
      hasBorder: true,
      content: (
        <>
          <div className="text-base-content/70 mb-0.5 text-[10px] font-medium uppercase tracking-widest">{opts.rateLabel}</div>
          <div className="text-base-content font-mono text-xs font-semibold tabular-nums">
            {opts.rateUnavailable ? "—" : `${formatPercentage(opts.currentRate)}%`}
          </div>
        </>
      ),
    });

    // 30-day projected yield with raw token tooltip on hover
    const yieldColorClass = opts.yield30dUsd === 0
      ? "text-base-content/70"
      : opts.isNegative ? "text-error" : "text-success";
    const signPrefix = opts.isNegative && opts.yield30dUsd !== 0 ? "-" : "";
    const rawYieldFormatted = Math.abs(opts.yield30dRaw).toLocaleString(undefined, { maximumFractionDigits: 4 });

    columns.push({
      key: "30d-yield",
      content: (
        <>
          <div className="text-base-content/70 mb-0.5 text-[10px] font-medium uppercase tracking-widest">30D Yield</div>
          <div className="group/yield relative cursor-help">
            <div className={`font-mono text-xs font-semibold tabular-nums ${yieldColorClass}`}>
              {opts.yield30dUsd === 0 ? "—" : `${signPrefix}${formatCurrencyCompact(Math.abs(opts.yield30dUsd))}`}
            </div>
            {opts.yield30dUsd !== 0 && (
              <span className="bg-base-300 text-base-content pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded px-2 py-1 text-[10px] opacity-0 shadow-lg transition-opacity group-hover/yield:opacity-100">
                {signPrefix}{rawYieldFormatted} {opts.tokenName}
              </span>
            )}
          </div>
        </>
      ),
    });
  }

  opts.extraStats.forEach((stat, index) => {
    const isLast = index === opts.extraStats.length - 1;
    columns.push({
      key: `extra-${index}`,
      hasBorder: !isLast,
      content: (
        <>
          <div className="text-base-content/70 mb-0.5 text-[10px] font-medium uppercase tracking-widest">{stat.label}</div>
          <div className="font-mono text-xs font-semibold tabular-nums">{stat.value}</div>
        </>
      ),
    });
  });

  return columns;
}

export const BasePosition: FC<BasePositionProps> = ({
  icon,
  name,
  tokenAddress,
  tokenPrice,
  tokenDecimals,
  tokenBalance,
  protocolName,
  networkType,
  currentRate,
  rateUnavailable,
  positionType,
  rateLabel = positionType === "supply" ? "APY" : "APR",
  containerClassName,
  hideBalanceColumn = false,
  hideRateColumns = false,
  subtitle,
  infoButton,
  afterInfoContent,
  renderName,
  showInfoDropdown = false,
  showExpandIndicator = true,
  defaultExpanded = false,
  suppressDisabledMessage = false,
  actionsDisabled = false,
  actionsDisabledReason,
  extraActions,
  controlledExpanded,
  onToggleExpanded,
  actions,
  optimalRateOverride: _optimalRateOverride,
  extraStats = [],
  balanceClassName,
  isNegativeBalance = false,
  showNoBalanceLabel = false,
  noBalanceText = "No balance",
  beforeActionsContent,
  headerQuickAction,
  adlActive = false,
  adlProtected = false,
}) => {
  const expanded = useToggle(defaultExpanded);
  const isExpanded = controlledExpanded ?? expanded.isOpen;

  const disabledMessage =
    actionsDisabledReason ||
    (networkType === "starknet"
      ? "Action unavailable for this market"
      : "Action unavailable");

  const hasAnyActions = actions.length > 0;

  // Calculate 30-day projected yield (USD and raw token)
  const normalizedTokenBal = typeof tokenBalance === "bigint" ? tokenBalance : BigInt(tokenBalance || 0);
  const tokenAmountNum = Number(normalizedTokenBal) / (10 ** (tokenDecimals ?? 18));
  const tokenPriceUsd = tokenPrice ? Number(tokenPrice) / 1e8 : 0;
  const balanceUsdForYield = tokenAmountNum * tokenPriceUsd;
  const yield30dUsd = balanceUsdForYield * (currentRate / 100) * (30 / 365);
  const yield30dRaw = tokenAmountNum * (currentRate / 100) * (30 / 365);

  // Toggle expanded state - memoized to avoid recreation on every render
  const toggleExpanded = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest(".dropdown")) {
      return;
    }
    if (!hasAnyActions) {
      return;
    }
    if (onToggleExpanded) {
      onToggleExpanded();
    } else {
      expanded.toggle();
    }
  }, [hasAnyActions, onToggleExpanded, expanded]);

  // Default info button using shared PositionInfoDropdown component
  const defaultInfoButton = (
    <PositionInfoDropdown
      name={name}
      tokenAddress={tokenAddress}
      protocolName={protocolName}
      positionType={positionType === "supply" ? "Supply Position" : "Borrow Position"}
    />
  );

  const infoButtonNode = infoButton ?? (showInfoDropdown ? defaultInfoButton : null);

  // Common balance props for reuse
  const balanceProps = {
    tokenAddress,
    tokenBalance,
    tokenPrice,
    tokenDecimals,
    tokenSymbol: name,
    isNegative: isNegativeBalance,
    className: balanceClassName,
    showNoBalanceLabel,
    noBalanceText,
  };

  // Build stat columns using extracted helper
  const statColumns = buildStatColumns({
    hideBalanceColumn,
    balanceProps,
    rateLabel,
    rateUnavailable,
    currentRate,
    yield30dUsd,
    yield30dRaw,
    tokenName: name,
    isNegative: isNegativeBalance,
    hideRateColumns,
    extraStats,
  });

  const baseStatColumns = (hideBalanceColumn ? 0 : 1) + (hideRateColumns ? 0 : 2);
  const totalStatColumns = baseStatColumns + extraStats.length;
  const statColumnClassMap: Record<number, string> = {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-3",
    4: "grid-cols-4",
    5: "grid-cols-5",
    6: "grid-cols-6",
  };
  const statGridClass = statColumnClassMap[totalStatColumns] ?? "grid-cols-3";

  return (
    <>
      {/* Container */}
      <div
        className={clsx(
          "bg-base-200/30 border-base-300/40 w-full border transition-all duration-200",
          isExpanded && hasAnyActions ? "px-4 pb-0 pt-4 sm:px-5" : "p-4 sm:p-5",
          hasAnyActions ? "hover:bg-base-200/60 hover:border-base-content/15 cursor-pointer" : "cursor-default",
          !containerClassName?.includes("rounded") && "rounded-xl",
          containerClassName,
          adlActive && "border-l-2 border-l-green-400/70 shadow-[inset_4px_0_8px_-4px_rgba(74,222,128,0.25)]",
          adlProtected && "border-r-2 border-r-green-400/70 shadow-[inset_-4px_0_8px_-4px_rgba(74,222,128,0.25)]"
        )}
        onClick={toggleExpanded}
      >
        {/* Mobile Layout (< md) - single row, spread out */}
        <div className="flex items-center gap-2 sm:gap-3 md:hidden">
          {/* Token icon + name */}
          <div className="flex flex-shrink-0 items-center gap-1.5" title={name}>
            <div className="from-base-200 to-base-300/50 ring-base-300/50 relative size-7 flex-shrink-0 rounded-lg bg-gradient-to-br p-0.5 ring-1">
              <Image src={icon} alt={`${name} icon`} fill className="rounded object-contain" />
            </div>
            <span className="max-w-[100px] truncate text-sm font-bold leading-none tracking-tight" title={name}>
              <TokenNameContent name={name} tokenAddress={tokenAddress} renderName={renderName} priceUsd={tokenPriceUsd} variant="mobile" />
            </span>
            {infoButtonNode && (
              <div className="hidden flex-shrink-0 sm:block" onClick={stopPropagation}>
                {infoButtonNode}
              </div>
            )}
            {afterInfoContent && <div className="hidden sm:block" onClick={stopPropagation}>{afterInfoContent}</div>}
          </div>

          {/* Stats - spread out across available space */}
          <div className="flex min-w-0 flex-1 items-center justify-around">
            {!hideBalanceColumn && (
              <div className="flex flex-col items-center text-center">
                <div className="text-base-content/70 text-[8px] font-medium uppercase tracking-widest">Bal</div>
                <div className="font-mono text-[11px] font-semibold tabular-nums">
                  <BalanceDisplay {...balanceProps} compact />
                </div>
              </div>
            )}
            {!hideRateColumns && (
              <div className="flex flex-col items-center text-center">
                <div className="text-base-content/70 text-[8px] font-medium uppercase tracking-widest">{rateLabel}</div>
                <div className="text-base-content font-mono text-[11px] font-semibold tabular-nums">
                  {rateUnavailable ? "—" : `${formatPercentage(currentRate)}%`}
                </div>
              </div>
            )}
            {/* 30D yield - hidden on very narrow screens */}
            {!hideRateColumns && (
              <div className="hidden flex-col items-center text-center min-[400px]:flex">
                <div className="text-base-content/70 text-[8px] font-medium uppercase tracking-widest">30D</div>
                <div className={`font-mono text-[11px] font-semibold tabular-nums ${yield30dUsd === 0 ? "text-base-content/70" : isNegativeBalance ? "text-error" : "text-success"}`}>
                  {yield30dUsd === 0 ? "—" : `${isNegativeBalance ? "-" : ""}${formatCurrencyCompact(Math.abs(yield30dUsd))}`}
                </div>
              </div>
            )}
            {/* Extra stats (e.g. LP Amount / Fees) — surfaced on mobile too */}
            {extraStats.map((stat, i) => (
              <div key={`m-extra-${i}`} className="flex flex-col items-center text-center">
                <div className="text-base-content/70 text-[8px] font-medium uppercase tracking-widest">{stat.label}</div>
                <div className="font-mono text-[11px] font-semibold tabular-nums">{stat.value}</div>
              </div>
            ))}
          </div>

          {/* Quick action + expand indicator */}
          <div className="flex flex-shrink-0 items-center gap-1">
            {headerQuickAction}
            {hasAnyActions && showExpandIndicator && (
              <ExpandIndicator isExpanded={isExpanded} size="sm" />
            )}
          </div>
        </div>

        {/* Desktop Layout (>= md) */}
        <div className="relative hidden gap-0 md:grid md:grid-cols-12">
          {/* Token */}
          <div className="flex min-w-0 items-center md:col-span-3">
            <div className="from-base-200 to-base-300/50 ring-base-300/50 relative size-10 min-h-[40px] min-w-[40px] rounded-xl bg-gradient-to-br p-1.5 ring-1">
              <Image src={icon} alt={`${name} icon`} fill className="rounded-lg object-contain" />
            </div>
            <div className="ml-3 flex min-w-0 items-center gap-1.5">
              <div className="flex min-w-0 flex-col">
                <TokenNameContent name={name} tokenAddress={tokenAddress} renderName={renderName} subtitle={subtitle} priceUsd={tokenPriceUsd} variant="desktop" />
              </div>
            </div>
            {infoButtonNode && (
              <div className="ml-1.5 flex-shrink-0" onClick={stopPropagation}>
                {infoButtonNode}
              </div>
            )}
            {afterInfoContent && <div onClick={stopPropagation}>{afterInfoContent}</div>}
          </div>

          {/* Stats: Rates */}
          <div className={`grid items-center gap-0 md:col-span-8 ${statGridClass}`}>
            {statColumns.map((column, index) => {
              const isLast = index === statColumns.length - 1;
              const borderClass = !isLast && column.hasBorder !== false ? "border-r border-base-300/50" : "";
              return (
                <div key={column.key} className={`px-3 ${borderClass}`}>
                  {column.content}
                </div>
              );
            })}
          </div>

          {/* Expand Indicator and quick action */}
          <div className="flex items-center justify-end gap-2 md:col-span-1">
            {headerQuickAction}
            {hasAnyActions && showExpandIndicator && (
              <ExpandIndicator isExpanded={isExpanded} size="md" />
            )}
          </div>
        </div>

        {/* Action Buttons - Only visible when expanded */}
        {isExpanded && hasAnyActions && (
          <div className="border-base-300/50 -mx-4 mt-3 border-t pt-2" onClick={stopPropagation}>
            {beforeActionsContent}
            {/* Unified segmented bar - centered */}
            <div className="flex w-full justify-center pb-0">
              <SegmentedActionBar
                autoCompact
                className="w-full"
                actions={actions}
              />
            </div>
          </div>
        )}

        {isExpanded && actionsDisabled && !suppressDisabledMessage && (
          <div className="text-base-content/50 mt-3 text-sm" onClick={stopPropagation}>
            {disabledMessage}
          </div>
        )}

        {isExpanded && extraActions && <div className="mt-3" onClick={stopPropagation}>{extraActions}</div>}
      </div>
    </>
  );
};

BasePosition.displayName = "BasePosition";

// Hook to get common position state
export function usePositionState({
  networkType,
  tokenBalance,
  actionsDisabled = false,
  actionsDisabledReason,
}: {
  networkType: "evm" | "starknet";
  tokenBalance: bigint;
  actionsDisabled?: boolean;
  actionsDisabledReason?: string;
}) {
  const { evm, starknet } = useWalletConnection();
  const isWalletConnected = networkType === "evm" ? evm.isConnected : starknet.isConnected;
  const hasBalance = typeof tokenBalance === "bigint" ? tokenBalance > 0n : (tokenBalance ?? 0) > 0;
  const disabledMessage =
    actionsDisabledReason ||
    (networkType === "starknet"
      ? "Action unavailable for this market"
      : "Action unavailable");

  return {
    isWalletConnected,
    hasBalance,
    disabledMessage,
    isActionDisabled: !isWalletConnected || actionsDisabled,
  };
}

export default BasePosition;
