import { useCallback, useMemo } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { formatUnits } from "viem";
import type { ProtocolPosition } from "~~/components/protocol-view/protocolView.types";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { qk } from "~~/lib/queryKeys";
import { isolatedMarketRisk, type IsolatedMarketRisk } from "~~/utils/position";
import { getMorphoMarketRisk } from "~~/utils/morpho/positionRisk";
import { type MorphoMarket, sortMarketsByLiquidityDesc } from "~~/utils/morpho/markets";
import { fetchMorphoMarkets as fetchMorphoMarketsApi } from "~~/utils/morpho/marketApi";
export { sortMarketsByLiquidityDesc, type MorphoMarket, type MorphoMarketAsset, type MorphoMarketState } from "~~/utils/morpho/markets";
import { logger } from "~~/utils/logger";

// ============ Types ============

export interface MorphoPosition {
  market: MorphoMarket;
  supplyShares: string;
  supplyAssets: number;
  supplyAssetsRaw?: string;
  borrowAssetsRaw?: string;
  collateralRaw?: string;
  collateralValueInLoanUnits?: string;
  borrowShares: string;
  borrowAssets: number;
  collateral: number;
  healthFactor: number | null;
}

export interface MorphoUserData {
  address: string;
  marketPositions: MorphoPosition[];
}

// ============ Market Context (for lending instructions) ============

export interface MorphoMarketContext {
  marketId: string;
  loanToken: string;
  collateralToken: string;
  oracle: string;
  irm: string;
  lltv: bigint;
}

export function createMorphoContext(market: MorphoMarket): MorphoMarketContext {
  return {
    marketId: market.uniqueKey,
    loanToken: market.loanAsset.address,
    collateralToken: market.collateralAsset?.address || "",
    oracle: market.oracle?.address || "",
    irm: market.irmAddress,
    lltv: BigInt(market.lltv),
  };
}

// ============ Position Row (for display) ============

export interface MorphoPositionRow {
  key: string;
  market: MorphoMarket;
  context: MorphoMarketContext;
  collateralSymbol: string;
  loanSymbol: string;
  // Collateral position
  collateralBalance: bigint;
  collateralBalanceUsd: number;
  collateralDecimals: number;
  supplyBalance: bigint;
  supplyBalanceUsd: number;
  // Borrow position  
  borrowBalance: bigint;
  borrowBalanceUsd: number;
  borrowDecimals: number;
  // Rates
  supplyApy: number;
  borrowApy: number;
  // Risk
  marketRisk: IsolatedMarketRisk;
  lltv: number; // as percentage (0-100)
  currentLtv: number | null; // as percentage
  healthFactor: number | null;
  isHealthy: boolean;
  // Display
  hasCollateral: boolean;
  hasDebt: boolean;
}

// ============ API Fetchers ============

async function fetchMorphoPositions(
  chainId: number,
  userAddress: string
): Promise<MorphoPosition[]> {
  // On-chain data includes positions that Morpho's indexer has not picked up yet.
  const response = await fetch(
    `/api/morpho/${chainId}/positions-onchain?user=${userAddress}`
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch Morpho positions (HTTP ${response.status})`);
  }
  const data = await response.json();
  const positions = data?.userByAddress?.marketPositions;
  if (!Array.isArray(positions)) {
    throw new Error("Invalid Morpho positions response");
  }
  return positions;
}

// ============ Hook Result ============

interface UseMorphoLendingPositionsResult {
  // All markets available on this chain
  markets: MorphoMarket[];
  // User positions as rows
  rows: MorphoPositionRow[];
  // Positions with collateral (for supply display)
  suppliedPositions: ProtocolPosition[];
  // Positions with debt (for borrow display)
  borrowedPositions: ProtocolPosition[];
  // Loading states
  isLoadingMarkets: boolean;
  isLoadingPositions: boolean;
  hasLoadedOnce: boolean;
  isUpdating: boolean;
  // Refetch
  refetchPositions: () => void;
  refetchMarkets: () => void;
  // Errors
  marketsError: unknown;
  positionsError: unknown;
}

// ============ Main Hook ============

export function useMorphoLendingPositions(
  chainId: number,
  userAddress: string | undefined
): UseMorphoLendingPositionsResult {
  // Fetch markets
  const {
    data: markets = [],
    isLoading: isLoadingMarkets,
    isFetching: isFetchingMarkets,
    error: marketsError,
    refetch: refetchMarkets,
  } = useQuery({
    queryKey: qk.morpho.markets(chainId),
    queryFn: () => fetchMorphoMarketsApi(chainId),
    staleTime: 10_000, // 10 seconds
    refetchOnWindowFocus: false,
    enabled: chainId > 0,
  });

  // Fetch user positions
  const {
    data: positions,
    isLoading: isLoadingPositions,
    isFetching: isFetchingPositions,
    error: positionsError,
    refetch: refetchPositions,
  } = useQuery({
    queryKey: qk.morpho.positions(chainId, userAddress as string),
    queryFn: () => fetchMorphoPositions(chainId, userAddress as string),
    staleTime: 30_000, // 30 seconds
    refetchOnWindowFocus: false,
    enabled: chainId > 0 && !!userAddress,
  });

  // Data belongs to the current query key and survives failed background refreshes.
  // A failed initial request (or its pending retry) has never loaded successfully.
  const hasLoadedOnce = positions !== undefined;

  // Build position rows
  const rows = useMemo<MorphoPositionRow[]>(() => {
    if (!positions?.length) {
      return [];
    }

    return positions
      .filter((pos) => pos.collateral > 0 || pos.borrowAssets > 0 || pos.supplyAssets > 0)
      .map((pos): MorphoPositionRow => {
        const market = pos.market;
        const context = createMorphoContext(market);

        const collateralDecimals = market.collateralAsset?.decimals ?? 18;
        const loanDecimals = market.loanAsset.decimals;

        const collateralBalance = BigInt(pos.collateralRaw ?? Math.floor(pos.collateral));
        const borrowBalance = BigInt(pos.borrowAssetsRaw ?? Math.floor(pos.borrowAssets));

        const collateralPriceUsd = market.collateralAsset?.priceUsd || 0;
        const loanPriceUsd = market.loanAsset.priceUsd || 0;

        const collateralBalanceNum = Number(
          formatUnits(collateralBalance, collateralDecimals)
        );
        const supplyBalance = BigInt(pos.supplyAssetsRaw ?? Math.floor(pos.supplyAssets));
        const supplyBalanceUsd = Number(formatUnits(supplyBalance, loanDecimals)) * loanPriceUsd;
        const borrowBalanceNum = Number(formatUnits(borrowBalance, loanDecimals));

        const collateralBalanceUsd = collateralBalanceNum * collateralPriceUsd;
        const borrowBalanceUsd = borrowBalanceNum * loanPriceUsd;

        const marketRisk = getMorphoMarketRisk({
          collateralBalance, collateralDecimals, borrowBalance, borrowDecimals: loanDecimals,
          lltv: context.lltv,
          collateralValueInLoanUnits: pos.collateralValueInLoanUnits == null ? undefined : BigInt(pos.collateralValueInLoanUnits),
          healthFactor: pos.healthFactor,
        });
        const { ltv: currentLtv, healthFactor } = isolatedMarketRisk(marketRisk);

        return {
          key: market.uniqueKey,
          market,
          context,
          collateralSymbol: market.collateralAsset?.symbol || "?",
          loanSymbol: market.loanAsset.symbol,
          collateralBalance,
          collateralBalanceUsd,
          collateralDecimals,
          supplyBalance,
          supplyBalanceUsd,
          borrowBalance,
          borrowBalanceUsd,
          borrowDecimals: loanDecimals,
          supplyApy: market.state.supplyApy * 100,
          borrowApy: market.state.borrowApy * 100,
          marketRisk,
          lltv: marketRisk.liquidationLtv * 100,
          currentLtv,
          healthFactor,
          isHealthy: healthFactor !== null && healthFactor >= 1,
          hasCollateral: pos.collateral > 0,
          hasDebt: pos.borrowAssets > 0,
        };
      });
  }, [positions]);

  // Convert to ProtocolPosition format for compatibility
  const suppliedPositions = useMemo<ProtocolPosition[]>(() => {
    return rows.flatMap(row => {
      const assets: ProtocolPosition[] = [];
      if (row.hasCollateral) assets.push({
        icon: tokenNameToLogo(row.collateralSymbol.toLowerCase()), name: row.collateralSymbol,
        balance: row.collateralBalanceUsd, tokenBalance: row.collateralBalance,
        currentRate: 0, tokenAddress: row.market.collateralAsset?.address ?? "",
        tokenDecimals: row.collateralDecimals, tokenSymbol: row.collateralSymbol,
        tokenPrice: BigInt(Math.floor((row.market.collateralAsset?.priceUsd ?? 0) * 1e8)),
      });
      if (row.supplyBalance > 0n) assets.push({
        icon: tokenNameToLogo(row.loanSymbol.toLowerCase()), name: row.loanSymbol,
        balance: row.supplyBalanceUsd, tokenBalance: row.supplyBalance,
        currentRate: row.supplyApy, tokenAddress: row.market.loanAsset.address,
        tokenDecimals: row.borrowDecimals, tokenSymbol: row.loanSymbol,
        tokenPrice: BigInt(Math.floor((row.market.loanAsset.priceUsd ?? 0) * 1e8)),
      });
      return assets;
    });
  }, [rows]);

  const borrowedPositions = useMemo<ProtocolPosition[]>(() => {
    return rows
      .filter((r) => r.hasDebt)
      .map((row) => ({
        icon: tokenNameToLogo(row.loanSymbol.toLowerCase()),
        name: row.loanSymbol,
        balance: row.borrowBalanceUsd,
        tokenBalance: row.borrowBalance,
        currentRate: row.borrowApy,
        tokenAddress: row.market.loanAsset.address,
        tokenDecimals: row.borrowDecimals,
        tokenPrice: BigInt(
          Math.floor((row.market.loanAsset.priceUsd || 0) * 1e8)
        ),
        tokenSymbol: row.loanSymbol,
      }));
  }, [rows]);

  const isUpdating =
    (isFetchingMarkets && !isLoadingMarkets) ||
    (isFetchingPositions && !isLoadingPositions);

  return {
    markets,
    rows,
    suppliedPositions,
    borrowedPositions,
    isLoadingMarkets,
    isLoadingPositions,
    hasLoadedOnce,
    isUpdating,
    refetchPositions: useCallback(() => refetchPositions(), [refetchPositions]),
    refetchMarkets: useCallback(() => refetchMarkets(), [refetchMarkets]),
    marketsError,
    positionsError,
  };
}

// ============ Markets-only Hook (for market selection UI) ============

export function useMorphoMarkets(chainId: number, search?: string, showLowLiquidity?: boolean) {
  // Normalize search: empty string or undefined both mean no search
  const normalizedSearch = search?.trim() || undefined;

  const {
    data: markets = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: qk.morpho.markets(chainId, normalizedSearch, { showLowLiquidity }),
    queryFn: () => {
      logger.debug("[useMorphoMarkets] Fetching markets with search:", normalizedSearch || "(none)", "lowLiq:", showLowLiquidity);
      return fetchMorphoMarketsApi(chainId, { search: normalizedSearch, showLowLiquidity });
    },
    staleTime: 30_000, // Reduced from 60s to 30s for search responsiveness
    refetchOnWindowFocus: false,
    enabled: chainId > 0,
    // Keep previous markets visible while fetching new data (e.g. toggling low-liquidity)
    placeholderData: keepPreviousData,
    // Use select so sorting does not rerun unnecessarily
    select: (ms) => sortMarketsByLiquidityDesc(ms),
  });

  // Filter to only markets with both collateral and loan assets
  // Keep original conditions, but preserve the sorted order
  // When showLowLiquidity is on, relax the supplyAssets check (markets may have zero supply)
  const validMarkets = useMemo(() => {
    return markets.filter(
      (m) => m.collateralAsset && m.loanAsset &&
        (showLowLiquidity ||
          // Check either supplyAssets or supplyAssetsUsd (API may return one or both)
          ((m.state.supplyAssets ?? 0) > 0 || (m.state.supplyAssetsUsd ?? 0) > 0))
    );
  }, [markets, showLowLiquidity]);

  // Group by collateral/loan pair for display
  const marketPairs = useMemo(() => {
    const pairs = new Map<string, MorphoMarket[]>();
    validMarkets.forEach((m) => {
      const key = `${m.collateralAsset?.symbol}/${m.loanAsset.symbol}`;
      const existing = pairs.get(key) || [];
      existing.push(m);
      pairs.set(key, existing);
    });
    return pairs;
  }, [validMarkets]);

  return {
    markets: validMarkets,
    marketPairs,
    isLoading,
    error,
    refetch,
  };
}

