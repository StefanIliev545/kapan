import { type TokenCategory, matchesCategory } from "../../utils/tokenCategories";
import { canonicalizeTokenName } from "../../utils/tokenSymbols";

export const NETWORKS = {
  ethereum: "Ethereum",
  arbitrum: "Arbitrum",
  base: "Base",
  optimism: "Optimism",
  linea: "Linea",
  starknet: "Starknet",
} as const;

export const PROTOCOLS = {
  aave: "Aave",
  compound: "Compound",
  spark: "Spark",
  venus: "Venus",
  morpho: "Morpho",
  euler: "Euler",
  nostra: "Nostra",
  vesu: "Vesu",
} as const;

export type Network = keyof typeof NETWORKS;
export type Market = {
  id: string;
  network: Network;
  protocol: keyof typeof PROTOCOLS;
  symbol: string;
  pool?: string;
  collateral?: string;
  url?: string;
  /** Annual percentage points, normalized to APY for comparison. */
  supply: number | null;
  borrow: number | null;
  utilization?: number | null;
  suppliedUsd?: number | null;
  assetYield?: { symbol: string; apy: number; source: string };
};

export type MarketFilters = { q: string; network: Network | "all"; category: TokenCategory };
export const DEFAULT_FILTERS: MarketFilters = { q: "", network: "all", category: "all" };

export function readMarketFilters(params: Pick<URLSearchParams, "get">): MarketFilters {
  const network = params.get("network");
  const category = params.get("category");
  return {
    q: params.get("q") ?? "",
    network: network && Object.hasOwn(NETWORKS, network) ? (network as Network) : "all",
    category:
      category === "eth" || category === "stables" || category === "btc" || category === "pt" ? category : "all",
  };
}

export function asPercent(fraction: number | null | undefined): number | null {
  return typeof fraction === "number" && Number.isFinite(fraction * 100) ? fraction * 100 : null;
}

/** Daily compounding convention for the directory's indicative APY. */
export function aprToApy(apr: number): number | null {
  return asPercent(Math.expm1(365 * Math.log1p(apr / (365 * 100))));
}

export function compareValues(a: number | null | undefined, b: number | null | undefined, descending: boolean) {
  const hasA = typeof a === "number" && Number.isFinite(a);
  const hasB = typeof b === "number" && Number.isFinite(b);
  if (!hasA || !hasB) return Number(hasB) - Number(hasA);
  return descending ? b - a : a - b;
}

export type MarketGroup = { symbol: string; markets: Market[]; supply: Market | null; borrow: Market | null };

export function groupMarkets(markets: Market[], filters: MarketFilters, sort: "supply" | "borrow"): MarketGroup[] {
  const query = filters.q.trim().toLowerCase();
  const canonicalQuery = canonicalizeTokenName(query).toLowerCase();
  const groups = new Map<string, MarketGroup>();
  for (const market of markets) {
    if (filters.network !== "all" && market.network !== filters.network) continue;
    // PT collateral searches should show the matching pairs and the asset actually lent in each.
    if (
      !matchesCategory(market.symbol, filters.category) &&
      !(filters.category === "pt" && market.collateral && matchesCategory(market.collateral, "pt"))
    )
      continue;
    const symbol = canonicalizeTokenName(market.symbol);
    if (
      query &&
      !symbol.toLowerCase().includes(canonicalQuery) &&
      ![market.symbol, market.pool, market.collateral, market.protocol, market.network].some(v =>
        v?.toLowerCase().includes(query),
      )
    )
      continue;

    const group = groups.get(symbol) ?? ({ symbol, markets: [], supply: null, borrow: null } as MarketGroup);
    group.markets.push(market);
    if (compareValues(market.supply, group.supply?.supply, true) < 0) group.supply = market;
    if (compareValues(market.borrow, group.borrow?.borrow, false) < 0) group.borrow = market;
    groups.set(symbol, group);
  }
  return [...groups.values()].sort(
    (a, b) => compareValues(a[sort]?.[sort], b[sort]?.[sort], sort === "supply") || a.symbol.localeCompare(b.symbol),
  );
}
