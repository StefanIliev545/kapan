export interface MorphoMarketAsset {
  address: string;
  symbol: string;
  decimals: number;
  priceUsd: number | null;
}

export interface MorphoMarketState {
  supplyAssets: number;
  borrowAssets: number;
  utilization: number;
  supplyApy: number;
  borrowApy: number;
  // Prefer these if the API returns them
  liquidityAssets?: number;
  liquidityAssetsUsd?: number;
  supplyAssetsUsd?: number;
  borrowAssetsUsd?: number;
}

export interface MorphoMarket {
  id: string;
  uniqueKey: string;
  collateralAsset: MorphoMarketAsset | null;
  loanAsset: MorphoMarketAsset;
  oracle: { address: string } | null;
  irmAddress: string;
  lltv: string; // BigInt string like "860000000000000000"
  state: MorphoMarketState;
}

/**
 * Get USD-normalized liquidity for a market (preferred sort key)
 */
function getLiquidityUsd(m: MorphoMarket): number {
  // Best: direct USD metric from the API
  const apiUsd = m.state.liquidityAssetsUsd;
  if (typeof apiUsd === "number" && Number.isFinite(apiUsd)) return apiUsd;

  // Fallback #1: compute liquidityAssets * priceUsd (loan token)
  const liquidityAssets =
    (typeof m.state.liquidityAssets === "number" && Number.isFinite(m.state.liquidityAssets))
      ? m.state.liquidityAssets
      : Math.max(0, (m.state.supplyAssets || 0) - (m.state.borrowAssets || 0));

  const loanPrice = m.loanAsset.priceUsd ?? 0;
  return liquidityAssets * loanPrice;
}

/**
 * Sort markets by liquidity (USD-first, asset fallback)
 * Stable sort (preserves original order on ties)
 */
export function sortMarketsByLiquidityDesc(markets: MorphoMarket[]): MorphoMarket[] {
  return markets
    .map((m, i) => ({ m, i, liqUsd: getLiquidityUsd(m) }))
    .sort((a, b) => {
      if (b.liqUsd !== a.liqUsd) return b.liqUsd - a.liqUsd;

      // Secondary tie-breakers (nice-to-have):
      const bSupplyUsd = b.m.state.supplyAssetsUsd ?? 0;
      const aSupplyUsd = a.m.state.supplyAssetsUsd ?? 0;
      if (bSupplyUsd !== aSupplyUsd) return bSupplyUsd - aSupplyUsd;

      return a.i - b.i;
    })
    .map(x => x.m);
}
