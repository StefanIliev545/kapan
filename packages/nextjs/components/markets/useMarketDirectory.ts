import { useMemo } from "react";
import { type Market, type MarketFilters, type Network, aprToApy, asPercent } from "./marketDirectory";
import { useStarkMarkets } from "./useStarkMarkets";
import { useQuery } from "@tanstack/react-query";
import { useExternalYields } from "~~/hooks/useExternalYields";
import { useEulerVaultsQuery } from "~~/utils/euler/vaultApi";
import { getMorphoMarketUrl } from "~~/utils/morpho";
import { useMorphoMarketsQuery } from "~~/utils/morpho/marketApi";
import type { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

const EVM_CHAINS = { ethereum: 1, arbitrum: 42161, base: 8453, optimism: 10, linea: 59144 } as const;

type FindYield = ReturnType<typeof useExternalYields>["findYield"];
function assetYield(
  findYield: FindYield,
  address: string | undefined,
  symbol: string | undefined,
): Market["assetYield"] {
  if (!symbol) return undefined;
  const rate = findYield(address, symbol);
  if (!rate || !Number.isFinite(rate.apy)) return undefined;
  return { symbol, apy: rate.apy, source: rate.source === "pendle" ? "PT implied APY" : "Token yield" };
}

type GatewaySnapshot = Awaited<ReturnType<typeof getChainRateSnapshot>>;
async function fetchGatewayRates(chainId: number, signal: AbortSignal): Promise<GatewaySnapshot> {
  const response = await fetch(`/api/markets/${chainId}/rates`, { signal });
  if (!response.ok) throw new Error(`Network rates unavailable (${response.status})`);
  return response.json();
}

function useEvmMarkets(network: keyof typeof EVM_CHAINS, selected: MarketFilters["network"], findYield: FindYield) {
  const chainId = EVM_CHAINS[network];
  const enabled = selected === "all" || selected === network;
  const gateway = useQuery({
    queryKey: ["market-gateway-rates", chainId],
    queryFn: ({ signal }) => fetchGatewayRates(chainId, signal),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const hasMorpho = network === "ethereum" || network === "base" || network === "arbitrum";
  const morpho = useMorphoMarketsQuery(chainId, { enabled: enabled && hasMorpho });
  const euler = useEulerVaultsQuery(chainId, { enabled });
  const markets = useMemo((): Market[] => {
    if (!enabled) return [];
    const rows: Market[] = [];
    for (const row of gateway.data?.rows ?? []) {
      if (!row.symbol) continue;
      rows.push({
        id: `${network}-${row.protocol}-${row.tokenAddress}`,
        network,
        protocol: row.protocol,
        symbol: row.symbol,
        supply: aprToApy(row.supplyApr),
        borrow: aprToApy(row.borrowApr),
        assetYield: assetYield(findYield, row.tokenAddress, row.symbol),
      });
    }
    for (const market of (hasMorpho && morpho.data) || []) {
      const collateral = market.collateralAsset?.symbol;
      const symbol = market.loanAsset.symbol;
      // The loan asset earns the lending APY. PTs pledged as collateral have their own yield.
      rows.push({
        id: `${network}-morpho-${market.uniqueKey}`,
        network,
        protocol: "morpho",
        symbol,
        collateral,
        url: getMorphoMarketUrl(chainId, market.uniqueKey, collateral ?? "", symbol) ?? undefined,
        supply: asPercent(market.state?.supplyApy),
        borrow: asPercent(market.state?.borrowApy),
        utilization: asPercent(market.state?.utilization),
        suppliedUsd: market.state?.supplyAssetsUsd,
        assetYield: assetYield(findYield, market.collateralAsset?.address, collateral),
      });
    }
    for (const vault of euler.data ?? []) {
      rows.push({
        id: `${network}-euler-${vault.address}`,
        network,
        protocol: "euler",
        symbol: vault.asset.symbol,
        pool: vault.name,
        url: `https://app.euler.finance/vault/${vault.address}?network=${network}`,
        supply: vault.unreportedRates?.includes("supply") ? null : asPercent(vault.supplyApy),
        borrow:
          vault.unreportedRates?.includes("borrow") ||
          Number(vault.totalSupply) <= Number(vault.totalBorrows) ||
          (vault.availableBorrowCapacity !== null && Number(vault.availableBorrowCapacity) <= 0)
            ? null
            : asPercent(vault.borrowApy),
        utilization: asPercent(vault.utilization),
        assetYield: assetYield(findYield, vault.asset.address, vault.asset.symbol),
      });
    }
    return rows;
  }, [enabled, chainId, network, gateway.data, hasMorpho, morpho.data, euler.data, findYield]);
  return {
    markets,
    loading: enabled && (gateway.isLoading || euler.isLoading || (hasMorpho && morpho.isLoading)),
    error:
      enabled &&
      (gateway.isError || gateway.data?.complete === false || euler.isError || (hasMorpho && morpho.isError)),
  };
}

export function useMarketDirectory(network: Network | "all") {
  const { findYield } = useExternalYields(undefined, network !== "starknet", false);
  const ethereum = useEvmMarkets("ethereum", network, findYield);
  const arbitrum = useEvmMarkets("arbitrum", network, findYield);
  const base = useEvmMarkets("base", network, findYield);
  const optimism = useEvmMarkets("optimism", network, findYield);
  const linea = useEvmMarkets("linea", network, findYield);
  const stark = useStarkMarkets(network === "all" || network === "starknet");
  const markets = useMemo(
    () => [
      ...ethereum.markets,
      ...arbitrum.markets,
      ...base.markets,
      ...optimism.markets,
      ...linea.markets,
      ...stark.markets,
    ],
    [ethereum.markets, arbitrum.markets, base.markets, optimism.markets, linea.markets, stark.markets],
  );
  const sources = [ethereum, arbitrum, base, optimism, linea, stark];
  return { markets, loading: sources.some(source => source.loading), error: sources.some(source => source.error) };
}
