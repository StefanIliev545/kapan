import { formatUnits, maxUint256 } from "viem";
import type { IsolatedMarketRisk } from "../position";

export function getMorphoGatewayHealthFactor(position: {
  collateralBalance: bigint;
  borrowBalance: bigint;
  collateralValueUsd?: bigint;
  healthFactor?: bigint;
}): number | null {
  const hf = position.healthFactor;
  if (hf === undefined || hf === maxUint256 || position.borrowBalance === 0n) return null;
  // A failed oracle call leaves both fields zero. A finite positive factor already proves the oracle succeeded.
  if (hf === 0n && position.collateralBalance > 0n && !position.collateralValueUsd) return null;
  return Number(formatUnits(hf, 18));
}

interface MorphoRiskInput {
  collateralBalance: bigint;
  collateralDecimals: number;
  borrowBalance: bigint;
  borrowDecimals: number;
  lltv: bigint;
  collateralValueInLoanUnits?: bigint;
  healthFactor?: number | null;
}

export function getMorphoMarketRisk(input: MorphoRiskInput): IsolatedMarketRisk {
  const collateralAmount = Number(formatUnits(input.collateralBalance, input.collateralDecimals));
  const debtAmount = Number(formatUnits(input.borrowBalance, input.borrowDecimals));
  const liquidationLtv = Number(formatUnits(input.lltv, 18));
  let collateralValue: number | null = null;
  if (input.collateralValueInLoanUnits !== undefined && input.collateralValueInLoanUnits > 0n) {
    collateralValue = Number(formatUnits(input.collateralValueInLoanUnits, input.borrowDecimals));
  } else if (input.healthFactor != null && Number.isFinite(input.healthFactor) && input.healthFactor > 0 && debtAmount > 0 && liquidationLtv > 0) {
    // A reported oracle-based health factor also determines the collateral valuation.
    collateralValue = input.healthFactor * debtAmount / liquidationLtv;
  }
  return {
    collateralAmount,
    debtAmount,
    liquidationLtv,
    oraclePrice: collateralValue !== null && collateralAmount > 0 ? collateralValue / collateralAmount : null,
  };
}
