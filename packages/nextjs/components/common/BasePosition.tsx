"use client";

import { FC, ReactNode, useCallback } from "react";
import Image from "next/image";
import { FiatBalance } from "../FiatBalance";
import styles from "./BasePosition.module.css";
import { PharosGradeBadge } from "./PharosGradeBadge";
import { PositionInfoDropdown } from "./PositionInfoDropdown";
import { SegmentedAction, SegmentedActionBar } from "./SegmentedActionBar";
import { TokenSymbolDisplay } from "./TokenSymbolDisplay";
import clsx from "clsx";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { useToggle } from "~~/hooks/useModal";
import { isPTToken } from "~~/hooks/usePendlePTYields";
import { useWalletConnection } from "~~/hooks/useWalletConnection";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import formatPercentage from "~~/utils/formatPercentage";
import { projectionDays } from "~~/utils/netYield";

// Static handler for stopPropagation - extracted to module level to avoid recreation
const stopPropagation = (e: React.MouseEvent) => e.stopPropagation();

// ====================
// Sub-components to reduce duplication
// ====================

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
}) => {
  if (showNoBalanceLabel) {
    return <span className="text-base-content/50">{noBalanceText}</span>;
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
  yieldMaturity?: Date;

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
  renderName?: BasePositionProps["renderName"];
  subtitle?: ReactNode;
  /** USD price (already converted from raw 1e8). When set and no `subtitle` is provided,
   *  shown under the token symbol so users can read prices at a glance from any position
   *  row. PT tokens skip this — their second row is the maturity date. */
  priceUsd?: number;
}> = ({ name, tokenAddress, renderName: renderNameFn, subtitle, priceUsd }) => {
  if (renderNameFn) return <>{renderNameFn(name)}</>;
  if (isPTToken(name)) {
    return (
      <span className="inline-flex min-w-0 items-start gap-1">
        <TokenSymbolDisplay symbol={name} size="sm" variant="stacked" />
        <PharosGradeBadge symbol={name} className="mt-0.5" />
      </span>
    );
  }
  const detail = subtitle ?? formatPriceForSubtitle(priceUsd ?? 0);
  return (
    <>
      <span className="flex min-w-0 items-center gap-1">
        <span className="break-all text-sm font-semibold leading-tight" title={name}>
          {name}
        </span>
        <PharosGradeBadge symbol={name} address={tokenAddress} />
      </span>
      {detail && <span className="text-xs tabular-nums leading-tight text-base-content/70">{detail}</span>}
    </>
  );
};

function PositionMetric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-tight text-base-content/75">{label}</dt>
      <dd className="mt-1 text-sm font-semibold tabular-nums leading-tight">{children}</dd>
    </div>
  );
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
  yieldMaturity,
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
    actionsDisabledReason || (networkType === "starknet" ? "Action unavailable for this market" : "Action unavailable");

  const hasAnyActions = actions.length > 0;

  // Calculate 30-day projected yield (USD and raw token)
  const normalizedTokenBal = typeof tokenBalance === "bigint" ? tokenBalance : BigInt(tokenBalance || 0);
  const tokenAmountNum = Number(normalizedTokenBal) / 10 ** (tokenDecimals ?? 18);
  const tokenPriceUsd = tokenPrice ? Number(tokenPrice) / 1e8 : 0;
  const days = projectionDays(30, yieldMaturity);
  const isBorrow = positionType === "borrow";
  const estimateLabel = isBorrow ? "Est. 30d cost" : days < 30 ? "Est. to maturity" : "Est. 30d yield";
  const projectedTokens = ((tokenAmountNum * (isBorrow ? Math.abs(currentRate) : currentRate)) / 100) * (days / 365);
  const hasRate = !rateUnavailable && Number.isFinite(projectedTokens);
  const projectedUsd = hasRate && tokenPriceUsd > 0 ? projectedTokens * tokenPriceUsd : null;
  const formattedEstimate = projectedUsd === null ? "—" : formatCurrencyCompact(projectedUsd);
  const estimateColor = !projectedUsd
    ? "text-base-content/70"
    : isBorrow || projectedUsd < 0
      ? "text-error"
      : "text-success";
  const tokenEstimate = hasRate
    ? `${projectedTokens.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${name}`
    : null;

  // Toggle expanded state - memoized to avoid recreation on every render
  const toggleExpanded = useCallback(
    (e: React.MouseEvent) => {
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
    },
    [hasAnyActions, onToggleExpanded, expanded],
  );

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

  const showStats = !hideBalanceColumn || !hideRateColumns || extraStats.length > 0;
  return (
    <div
      className={clsx(
        styles.frame,
        "w-full border border-base-content/10 bg-base-200/30 px-3 py-2.5",
        hasAnyActions && "cursor-pointer hover:border-base-content/20",
        !containerClassName?.includes("rounded") && "rounded-md",
        containerClassName,
        adlActive && "border-l-2 border-l-success",
        adlProtected && "border-r-2 border-r-success",
      )}
      onClick={toggleExpanded}
    >
      <div className={styles.row}>
        <div className={`${styles.asset} flex min-w-0 items-center gap-2`}>
          <Image src={icon} width={28} height={28} alt="" className="size-7 shrink-0 object-contain" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <TokenNameContent
              name={name}
              tokenAddress={tokenAddress}
              renderName={renderName}
              subtitle={subtitle}
              priceUsd={tokenPriceUsd}
            />
          </div>
        </div>
        {showStats && (
          <dl className={styles.stats}>
            {!hideBalanceColumn && (
              <PositionMetric label="Balance">
                <BalanceDisplay {...balanceProps} />
              </PositionMetric>
            )}
            {!hideRateColumns && (
              <>
                <PositionMetric label={rateLabel}>
                  {rateUnavailable ? "—" : `${formatPercentage(currentRate)}%`}
                </PositionMetric>
                <PositionMetric label={estimateLabel}>
                  <span className={estimateColor} title={tokenEstimate ?? undefined}>
                    {formattedEstimate}
                  </span>
                </PositionMetric>
              </>
            )}
            {extraStats.map((stat, index) => (
              <PositionMetric key={`${stat.label}-${index}`} label={stat.label}>
                {stat.value}
              </PositionMetric>
            ))}
          </dl>
        )}
        <div className={`${styles.controls} flex items-center justify-end gap-1`}>
          {infoButtonNode && (
            <div className={styles.info} onClick={stopPropagation}>
              {infoButtonNode}
            </div>
          )}
          {afterInfoContent && <div onClick={stopPropagation}>{afterInfoContent}</div>}
          {headerQuickAction && <div onClick={stopPropagation}>{headerQuickAction}</div>}
          {hasAnyActions && (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Hide" : "Show"} ${name} ${positionType} actions`}
              className={
                showExpandIndicator
                  ? "grid size-8 shrink-0 place-items-center rounded text-base-content/75 hover:bg-base-300 focus-visible:outline"
                  : "sr-only focus:not-sr-only"
              }
            >
              {isExpanded ? (
                <ChevronUpIcon className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDownIcon className="size-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons - Only visible when expanded */}
      {isExpanded && hasAnyActions && (
        <div className="mt-2 border-t border-base-content/10 pt-2" onClick={stopPropagation}>
          {beforeActionsContent}
          {/* Unified segmented bar - centered */}
          <div className="flex w-full justify-center pb-0">
            <SegmentedActionBar autoCompact className="w-full" actions={actions} />
          </div>
        </div>
      )}

      {isExpanded && actionsDisabled && !suppressDisabledMessage && (
        <div className="mt-3 text-sm text-base-content/50" onClick={stopPropagation}>
          {disabledMessage}
        </div>
      )}

      {isExpanded && extraActions && (
        <div className="mt-3" onClick={stopPropagation}>
          {extraActions}
        </div>
      )}
    </div>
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
    actionsDisabledReason || (networkType === "starknet" ? "Action unavailable for this market" : "Action unavailable");

  return {
    isWalletConnected,
    hasBalance,
    disabledMessage,
    isActionDisabled: !isWalletConnected || actionsDisabled,
  };
}

export default BasePosition;
