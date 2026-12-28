"use client";

import { FC, ReactNode } from "react";
import { PositionInfoDropdown } from "./PositionInfoDropdown";
import type { SegmentedAction } from "./SegmentedActionBar";
import { PharosGradeBadge } from "./PharosGradeBadge";
import { TokenSymbolDisplay } from "./TokenSymbolDisplay";
import { TokenIcon } from "~~/components/app-ui/TokenIcon";
import { isPTToken } from "~~/hooks/usePendlePTYields";
import { useWalletConnection } from "~~/hooks/useWalletConnection";
import { formatUsdExact as formatUsd } from "~~/utils/formatNumber";

/**
 * One supplied or borrowed token inside a position card. Redesigned from
 * docs/redesign/screens/positions.html: icon, name and price on the left, amount and value on the
 * right, then rate and 30-day figure, then the actions as plain words. The actions are always
 * visible; rows no longer expand, so `controlledExpanded`, `onToggleExpanded`, `defaultExpanded`
 * and `showExpandIndicator` are accepted for compatibility and ignored.
 *
 * Colour: nothing here is green or red by default. Gold is reserved for "better for the user"
 * (callers pass that through `headerQuickAction`, e.g. "Move to 3.94%"); risk colour belongs to
 * the LTV line of the card, not to a debt simply existing.
 */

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



const MINUS = "\u2212";

/** Token amounts: 2 decimals, or 4 when below 1 */
const formatTokenAmount = (value: number) => {
  const digits = value !== 0 && Math.abs(value) < 1 ? 4 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

/** Token price under the symbol. More decimals for sub-dollar tokens so a de-peg is readable. */
function formatPriceForSubtitle(priceUsd: number): string | null {
  if (!isFinite(priceUsd) || priceUsd <= 0) return null;
  if (priceUsd >= 1) return formatUsd(priceUsd);
  if (priceUsd >= 0.001) return `$${priceUsd.toFixed(4)}`;
  if (priceUsd >= 0.0000001) return `$${priceUsd.toFixed(7)}`;
  return "<$0.0000001";
}

/** Token name with the Pharos grade, and the price (or the caller's subtitle) under it */
const TokenNameContent: FC<{
  name: string;
  /** Contract address: lets the Pharos grade badge match exactly (duplicate tickers) */
  tokenAddress?: string;
  renderName?: (name: string) => ReactNode;
  subtitle?: ReactNode;
  priceUsd?: number;
}> = ({ name, tokenAddress, renderName, subtitle, priceUsd }) => {
  if (renderName) return <>{renderName(name)}</>;
  if (isPTToken(name)) {
    // PT tokens: the second line is the maturity date, drawn by TokenSymbolDisplay
    return (
      <span className="inline-flex items-start gap-1.5">
        <TokenSymbolDisplay symbol={name} size="sm" variant="stacked" />
        <PharosGradeBadge symbol={name} className="mt-[3px]" />
      </span>
    );
  }
  const priceLabel = subtitle ? null : formatPriceForSubtitle(priceUsd ?? 0);
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="text-k-text truncate text-[17px] font-semibold leading-tight" title={name}>
          {name}
        </span>
        <PharosGradeBadge symbol={name} address={tokenAddress} />
      </span>
      {subtitle ? (
        <span className="text-k-muted block truncate text-sm">{subtitle}</span>
      ) : priceLabel ? (
        <span className="text-k-muted block truncate text-sm">{priceLabel}</span>
      ) : null}
    </>
  );
};

const Stat: FC<{ label: string; children: ReactNode; title?: string }> = ({ label, children, title }) => (
  <div title={title}>
    <dt className="text-k-muted text-sm">{label}</dt>
    <dd className="text-k-text m-0 text-[17px]">{children}</dd>
  </div>
);

const actionClass = (action: SegmentedAction) => {
  if (action.disabled) return "text-k-muted cursor-not-allowed opacity-60";
  // "primary" marks the one thing worth doing (a cheaper place for the loan): gold
  return action.variant === "primary" ? "text-k-accent hover:brightness-110" : "text-k-text hover:text-white";
};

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
  positionType,
  rateLabel = positionType === "supply" ? "APY" : "APR",
  hideBalanceColumn = false,
  hideRateColumns = false,
  subtitle,
  infoButton,
  afterInfoContent,
  renderName,
  showInfoDropdown = false,
  suppressDisabledMessage = false,
  actionsDisabled = false,
  actionsDisabledReason,
  extraActions,
  actions,
  extraStats = [],
  isNegativeBalance = false,
  showNoBalanceLabel = false,
  noBalanceText = "No balance",
  beforeActionsContent,
  headerQuickAction,
  adlActive = false,
  adlProtected = false,
}) => {
  const disabledMessage =
    actionsDisabledReason ||
    (networkType === "starknet" ? "Action unavailable for this market" : "Action unavailable");

  // Amount, value and the 30-day figure (yearly amount x 30 / 365)
  const rawBalance = typeof tokenBalance === "bigint" ? tokenBalance : BigInt(tokenBalance || 0);
  const tokenAmount = Number(rawBalance) / 10 ** (tokenDecimals || 18);
  // Price is 1e8-scaled. Without one the value is unknown, so show a dash and never a default.
  const priceUsd = tokenPrice ? Number(tokenPrice) / 1e8 : 0;
  const hasPrice = priceUsd > 0;
  const valueUsd = tokenAmount * priceUsd;
  const thirtyDayUsd = valueUsd * (currentRate / 100) * (30 / 365);
  const thirtyDayTokens = tokenAmount * (currentRate / 100) * (30 / 365);
  const sign = isNegativeBalance && thirtyDayUsd !== 0 ? MINUS : "";

  const infoButtonNode =
    infoButton ??
    (showInfoDropdown ? (
      <PositionInfoDropdown
        name={name}
        tokenAddress={tokenAddress}
        protocolName={protocolName}
        positionType={positionType === "supply" ? "Supply Position" : "Borrow Position"}
      />
    ) : null);

  const automated = adlActive || adlProtected;

  return (
    <div className="w-full min-w-0">
      {/* Who and how much */}
      <div className="flex items-start gap-3">
        <TokenIcon src={icon} symbol={name} size={36} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <TokenNameContent name={name} tokenAddress={tokenAddress} renderName={renderName} subtitle={subtitle} priceUsd={priceUsd} />
        </div>
        {infoButtonNode && <div className="flex-none">{infoButtonNode}</div>}
        {afterInfoContent && <div className="flex-none">{afterInfoContent}</div>}
        {!hideBalanceColumn && (
          <div className="flex-none text-right">
            {showNoBalanceLabel ? (
              <div className="text-k-muted">{noBalanceText}</div>
            ) : (
              <>
                <div className="font-display text-k-text text-xl leading-tight">{formatTokenAmount(tokenAmount)}</div>
                <div className="text-k-muted text-sm">{hasPrice ? formatUsd(valueUsd) : "\u2014"}</div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Rate and what it means over 30 days */}
      {(!hideRateColumns || extraStats.length > 0) && (
        <dl className="m-0 mt-3.5 flex flex-wrap gap-x-8 gap-y-2">
          {!hideRateColumns && (
            <>
              <Stat label={rateLabel}>{currentRate.toFixed(2)}%</Stat>
              <Stat
                label="30 days"
                title={thirtyDayUsd !== 0 ? `${sign}${formatTokenAmount(Math.abs(thirtyDayTokens))} ${name}` : undefined}
              >
                {hasPrice ? `${sign}${formatUsd(Math.abs(thirtyDayUsd))}` : "\u2014"}
              </Stat>
            </>
          )}
          {extraStats.map((stat, index) => (
            <Stat key={`extra-${index}`} label={stat.label}>
              {stat.value}
            </Stat>
          ))}
        </dl>
      )}

      {automated && (
        <p className="text-k-accent m-0 mt-2 text-sm">
          {adlActive ? "Sold first if automation deleverages" : "Protected by automation"}
        </p>
      )}

      {beforeActionsContent}

      {/* Actions, as plain words. Each is at least 44px tall. */}
      {(actions.length > 0 || headerQuickAction) && (
        <div className="-mb-2 mt-1.5 flex flex-wrap items-center gap-x-5">
          {actions.map(action => (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              disabled={action.disabled}
              title={action.title}
              aria-label={action.ariaLabel ?? `${action.label} ${name}`}
              className={`h-11 transition-colors duration-150 ${actionClass(action)}`}
            >
              {action.label}
            </button>
          ))}
          {headerQuickAction}
        </div>
      )}

      {actionsDisabled && !suppressDisabledMessage && <p className="text-k-muted m-0 mt-2 text-sm">{disabledMessage}</p>}

      {extraActions && <div className="mt-3">{extraActions}</div>}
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
