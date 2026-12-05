import type { ProtocolPosition } from "~~/components/protocol-view/protocolView.types";
import type { ExternalYield } from "~~/hooks/useExternalYields";

const DAYS_IN_YEAR = 365;
const EPSILON = 1e-8;

type PositionLike = Pick<ProtocolPosition, "balance" | "currentRate"> & { yieldMaturity?: Date };

/** Symbol lookup can return another asset. Only the matching PT contract supplies a maturity. */
export function fixedYieldMaturity(address: string | undefined, source: ExternalYield | undefined): Date | undefined {
  if (!address || source?.source !== "pendle" || source.address.toLowerCase() !== address.toLowerCase()) return;
  const expiry = source.metadata?.expiry;
  return expiry && Number.isFinite(expiry.getTime()) ? expiry : undefined;
}

export function projectionDays(days: number, maturity?: Date, now = Date.now()): number {
  return maturity ? Math.min(days, Math.max(0, (maturity.getTime() - now) / 86_400_000)) : days;
}

export interface NetYieldMetrics {
  totalSupplied: number;
  totalBorrowed: number;
  netAnnualYield: number;
  netYield30d: number;
  netApyPercent: number | null;
  netBalance: number;
}

interface CalculateNetYieldOptions {
  /**
   * Optional override for the equity/net balance value used when computing the
   * APY. When omitted the function will use `totalSupplied - totalBorrowed`.
   */
  netBalanceOverride?: number;
  /** Number of days used for the period calculation (defaults to 30). */
  days?: number;
}

const toNumber = (value: number) => (Number.isFinite(value) ? value : 0);

const toDecimalRate = (rate: number) => toNumber(Math.abs(rate)) / 100;

/**
 * Calculates aggregate yield information for a set of supplied and borrowed
 * protocol positions. Balances are expected to be expressed in USD terms and
 * rates in percentage points (e.g. 5 for 5%).
 */
export const calculateNetYieldMetrics = (
  supplied: PositionLike[],
  borrowed: PositionLike[],
  options: CalculateNetYieldOptions = {},
): NetYieldMetrics => {
  let totalSupplied = 0;
  let totalBorrowed = 0;
  const days = options.days ?? 30;
  const now = Date.now();
  let projectedSupplyYield = 0;
  let supplyAnnualYield = 0;
  let borrowAnnualCost = 0;

  supplied.forEach(position => {
    const balance = toNumber(position.balance);
    if (balance <= 0) return;

    const earningDays = projectionDays(days, position.yieldMaturity, now);
    const annualYield = position.yieldMaturity && position.yieldMaturity.getTime() <= now
      ? 0
      : balance * toNumber(position.currentRate) / 100;
    totalSupplied += balance;
    supplyAnnualYield += annualYield;
    projectedSupplyYield += annualYield * (earningDays / DAYS_IN_YEAR);
  });

  borrowed.forEach(position => {
    const balance = Math.abs(toNumber(position.balance));
    if (balance <= 0) return;

    const rateDecimal = toDecimalRate(position.currentRate);

    totalBorrowed += balance;
    borrowAnnualCost += balance * rateDecimal;
  });

  const netAnnualYield = supplyAnnualYield - borrowAnnualCost;
  const computedNetBalance = totalSupplied - totalBorrowed;

  const baseForApy = options.netBalanceOverride ?? computedNetBalance;
  const denominator = Math.abs(baseForApy);
  const netApyPercent = denominator > EPSILON ? (netAnnualYield / denominator) * 100 : null;

  const netYield30d = projectedSupplyYield - borrowAnnualCost * (days / DAYS_IN_YEAR);

  return {
    totalSupplied,
    totalBorrowed,
    netAnnualYield,
    netYield30d,
    netApyPercent,
    netBalance: computedNetBalance,
  };
};

export default calculateNetYieldMetrics;
