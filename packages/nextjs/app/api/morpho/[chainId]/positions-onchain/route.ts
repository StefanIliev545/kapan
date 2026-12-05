import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, Address, Hex, Chain } from "viem";
import { base, arbitrum } from "viem/chains";
import deployedContracts from "~~/contracts/deployedContracts";
import { MORPHO_GRAPHQL_API } from "~~/utils/constants";
import { getMorphoGatewayHealthFactor } from "~~/utils/morpho/positionRisk";
import { normalizeMorphoAsset, readMorphoGraphQLItems } from "~~/utils/morpho/graphql";

// ============ Types ============

interface MorphoMarketAsset {
  address: string;
  symbol: string;
  decimals: number;
  priceUsd: number | null;
}

interface MorphoMarketState {
  supplyAssets: number;
  borrowAssets: number;
  utilization: number;
  supplyApy: number;
  borrowApy: number;
  liquidityAssets?: number;
  liquidityAssetsUsd?: number;
  supplyAssetsUsd?: number;
  borrowAssetsUsd?: number;
}

interface MorphoMarket {
  // `uniqueKey` is our internal name for the market's bytes32 id. The Morpho
  // GraphQL API now exposes this as `marketId` (the `id`/`uniqueKey` fields were
  // removed); see mapApiMarket where the API shape is normalized to this one.
  uniqueKey: string;
  collateralAsset: MorphoMarketAsset | null;
  loanAsset: MorphoMarketAsset;
  oracle: { address: string } | null;
  irmAddress: string;
  lltv: string;
  state: MorphoMarketState;
}

interface MorphoPosition {
  market: MorphoMarket;
  supplyShares: string;
  supplyAssets: number;
  borrowShares: string;
  borrowAssets: number;
  collateral: number;
  supplyAssetsRaw: string;
  borrowAssetsRaw: string;
  collateralRaw: string;
  collateralValueInLoanUnits?: string;
  healthFactor: number | null;
}

interface MarketParams {
  loanToken: Address;
  collateralToken: Address;
  oracle: Address;
  irm: Address;
  lltv: bigint;
}

// On-chain position can be returned as either an object or tuple array
// depending on how viem decodes the struct
type OnChainPositionTuple = [
  Hex,    // marketId
  Address, // loanToken
  Address, // collateralToken
  bigint,  // collateralBalance
  bigint,  // borrowBalance
  bigint,  // supplyBalance
  bigint,  // collateralValueUsd
  bigint,  // borrowValueUsd
  bigint,  // currentLtv
  bigint,  // maxLtv
  bigint,  // healthFactor
  boolean  // isHealthy
];

interface OnChainPositionObject {
  marketId: Hex;
  loanToken: Address;
  collateralToken: Address;
  collateralBalance: bigint;
  borrowBalance: bigint;
  supplyBalance: bigint;
  collateralValueUsd: bigint;
  borrowValueUsd: bigint;
  currentLtv: bigint;
  maxLtv: bigint;
  healthFactor: bigint;
  isHealthy: boolean;
}

type OnChainPosition = OnChainPositionTuple | OnChainPositionObject;

// Helper to normalize position data whether it's array or object
function normalizePosition(pos: OnChainPosition): OnChainPositionObject {
  if (Array.isArray(pos)) {
    return {
      marketId: pos[0],
      loanToken: pos[1],
      collateralToken: pos[2],
      collateralBalance: pos[3],
      borrowBalance: pos[4],
      supplyBalance: pos[5],
      collateralValueUsd: pos[6],
      borrowValueUsd: pos[7],
      currentLtv: pos[8],
      maxLtv: pos[9],
      healthFactor: pos[10],
      isHealthy: pos[11],
    };
  }
  return pos;
}

// ============ Constants ============

const BATCH_SIZE = 100; // Markets per on-chain call

// Chain configurations
const CHAIN_CONFIG: Record<number, { chain: Chain; rpcUrl?: string }> = {
  8453: { chain: base },
  42161: { chain: arbitrum },
};

// Get MorphoBlueGatewayView address and ABI for a chain
function getGatewayConfig(chainId: number) {
  const contracts = deployedContracts as Record<number, Record<string, { address: string; abi: any[] }>>;
  const chainContracts = contracts[chainId];
  if (!chainContracts?.MorphoBlueGatewayView) {
    return null;
  }
  return {
    address: chainContracts.MorphoBlueGatewayView.address as Address,
    abi: chainContracts.MorphoBlueGatewayView.abi,
  };
}

// ============ GraphQL Queries ============

// NOTE: Morpho API migrated from "whitelisted" to "listed" (dynamic listing via vaults).
// A market is listed as soon as a listed vault includes it.
// See: https://docs.morpho.org/tools/offchain/api/get-started/
const LISTED_MARKETS_QUERY = `
  query ListedMarkets($chainId: Int!, $first: Int!) {
    markets(
      first: $first
      orderBy: SupplyAssetsUsd
      orderDirection: Desc
      where: {
        chainId_in: [$chainId]
        listed: true
      }
    ) {
      items {
        marketId
        collateralAsset {
          address
          symbol
          decimals
          price { usd }
        }
        loanAsset {
          address
          symbol
          decimals
          price { usd }
        }
        oracle {
          address
        }
        irmAddress
        lltv
        state {
          supplyAssets
          borrowAssets
          utilization
          supplyApy
          borrowApy
          liquidityAssetsUsd
          supplyAssetsUsd
          borrowAssetsUsd
        }
      }
    }
  }
`;

// Uses the plural `marketPositions` root query (the old `userByAddress.marketPositions`
// traversal and the per-position `supplyAssets`/`borrowAssets`/`collateral` fields were
// removed; amounts now live under `state`, which mapApiPosition flattens back out).
const USER_POSITIONS_QUERY = `
  query GetUserPositions($userAddress: String!, $chainId: Int!) {
    marketPositions(
      first: 500
      where: { userAddress_in: [$userAddress], chainId_in: [$chainId] }
    ) {
      items {
        healthFactor
        market {
          marketId
          collateralAsset {
            address
            symbol
            decimals
            price { usd }
          }
          loanAsset {
            address
            symbol
            decimals
            price { usd }
          }
          oracle {
            address
          }
          irmAddress
          lltv
          state {
            utilization
            supplyApy
            borrowApy
          }
        }
        state {
          supplyShares
          supplyAssets
          borrowShares
          borrowAssets
          collateral
        }
      }
    }
  }
`;

// ============ Helpers ============

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Normalize a market object from the Morpho GraphQL API (keyed by `marketId`) into our
 * internal MorphoMarket shape (keyed by `uniqueKey`). Shared by the listed-markets query
 * and the market embedded in each user position. Input is the raw `any` JSON from the API.
 */
function mapApiMarket(m: any): MorphoMarket {
  return {
    uniqueKey: m.marketId,
    collateralAsset: m.collateralAsset ? normalizeMorphoAsset(m.collateralAsset) : null,
    loanAsset: normalizeMorphoAsset(m.loanAsset),
    oracle: m.oracle ?? null,
    irmAddress: m.irmAddress,
    lltv: m.lltv,
    state: m.state,
  };
}

function exactUnits(value: unknown): string {
  if (typeof value === "string" && /^\d+$/.test(value)) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  throw new Error("Missing or invalid raw position balance");
}

/**
 * Flatten a `marketPositions.items` entry into our internal MorphoPosition. The API nests
 * amounts under `state` as BigInt-strings; we coerce asset/collateral balances to numbers
 * (matching the on-chain path, which downstream code relies on) and keep shares as strings.
 */
function mapApiPosition(item: any): MorphoPosition {
  const state = item.state ?? {};
  return {
    market: mapApiMarket(item.market),
    supplyShares: String(state.supplyShares ?? "0"),
    supplyAssets: Number(state.supplyAssets ?? 0),
    borrowShares: String(state.borrowShares ?? "0"),
    borrowAssets: Number(state.borrowAssets ?? 0),
    collateral: Number(state.collateral ?? 0),
    supplyAssetsRaw: exactUnits(state.supplyAssets),
    borrowAssetsRaw: exactUnits(state.borrowAssets),
    collateralRaw: exactUnits(state.collateral),
    healthFactor: item.healthFactor ?? null,
  };
}

function marketToParams(market: MorphoMarket): MarketParams {
  return {
    loanToken: market.loanAsset.address as Address,
    collateralToken: (market.collateralAsset?.address || "0x0000000000000000000000000000000000000000") as Address,
    oracle: (market.oracle?.address || "0x0000000000000000000000000000000000000000") as Address,
    irm: market.irmAddress as Address,
    lltv: BigInt(market.lltv),
  };
}

function convertOnChainToPosition(
  rawPos: OnChainPosition,
  market: MorphoMarket,
): MorphoPosition | null {
  const pos = normalizePosition(rawPos);

  const collateralBalance = BigInt(pos.collateralBalance || 0);
  const borrowBalance = BigInt(pos.borrowBalance || 0);
  const supplyBalance = BigInt(pos.supplyBalance || 0);

  if (collateralBalance === 0n && borrowBalance === 0n && supplyBalance === 0n) {
    return null;
  }

  return {
    market,
    supplyShares: "0",
    supplyAssets: Number(supplyBalance),
    borrowShares: "0",
    borrowAssets: Number(borrowBalance),
    collateral: Number(collateralBalance),
    supplyAssetsRaw: supplyBalance.toString(),
    borrowAssetsRaw: borrowBalance.toString(),
    collateralRaw: collateralBalance.toString(),
    // The deployed view denominates collateralValueUsd in raw loan-token units.
    collateralValueInLoanUnits: pos.collateralValueUsd?.toString(),
    healthFactor: getMorphoGatewayHealthFactor(pos),
  };
}

// ============ API Functions ============

async function fetchMarkets(chainId: number): Promise<MorphoMarket[]> {
  const response = await fetch(MORPHO_GRAPHQL_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      query: LISTED_MARKETS_QUERY,
      variables: { chainId, first: 500 },
    }),
    next: { revalidate: 60 },
  });

  return (await readMorphoGraphQLItems<any>(response, "markets")).map(mapApiMarket);
}

async function fetchGraphQLPositions(
  chainId: number,
  userAddress: string
): Promise<MorphoPosition[]> {
  const response = await fetch(MORPHO_GRAPHQL_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      query: USER_POSITIONS_QUERY,
      variables: {
        chainId,
        userAddress: userAddress.toLowerCase(),
      },
    }),
  });

  return (await readMorphoGraphQLItems<any>(response, "marketPositions")).map(mapApiPosition);
}

async function fetchOnChainPositions(
  chainId: number,
  userAddress: string,
  markets: MorphoMarket[]
): Promise<Map<string, OnChainPosition>> {
  const gatewayConfig = getGatewayConfig(chainId);
  if (!gatewayConfig) {
    console.warn(`[positions-onchain] No gateway deployed for chain ${chainId}`);
    return new Map();
  }

  const chainConfig = CHAIN_CONFIG[chainId];
  if (!chainConfig) {
    console.warn(`[positions-onchain] Unsupported chain ${chainId}`);
    return new Map();
  }

  const client = createPublicClient({
    chain: chainConfig.chain,
    transport: http(chainConfig.rpcUrl),
  });

  const positionsMap = new Map<string, OnChainPosition>();
  const chunks = chunkArray(markets, BATCH_SIZE);

  const results = await Promise.allSettled(
    chunks.map(async (chunk) => {
      try {
        const marketParams = chunk.map(marketToParams);
        const positions = await client.readContract({
          address: gatewayConfig.address,
          abi: gatewayConfig.abi,
          functionName: "getPositionsForMarkets",
          args: [marketParams, userAddress as Address],
        }) as OnChainPosition[];
        return { chunk, positions };
      } catch (error) {
        console.error(`[positions-onchain] Batch failed:`, error);
        return { chunk, positions: [] };
      }
    })
  );

  for (const result of results) {
    if (result.status === "fulfilled" && result.value.positions) {
      const { chunk, positions } = result.value;
      positions.forEach((pos, i) => {
        const market = chunk[i];
        if (market) {
          const normalized = normalizePosition(pos);
          positionsMap.set(normalized.marketId.toLowerCase(), pos);
        }
      });
    }
  }

  return positionsMap;
}

// ============ Main Handler Helpers ============

/** Build a combined market lookup from listed markets and user GraphQL positions. */
function buildMarketLookup(
  markets: MorphoMarket[],
  graphQLPositions: MorphoPosition[],
): Map<string, MorphoMarket> {
  const marketByKey = new Map<string, MorphoMarket>();
  for (const m of markets) {
    marketByKey.set(m.uniqueKey.toLowerCase(), m);
  }
  // Add markets from GraphQL positions that aren't in our main list
  // This ensures we query on-chain for markets the user has positions in
  for (const pos of graphQLPositions) {
    const key = pos.market.uniqueKey.toLowerCase();
    if (!marketByKey.has(key)) {
      marketByKey.set(key, pos.market);
    }
  }
  return marketByKey;
}

/** Log debug info about non-zero on-chain positions. */
function logDebugPositions(onChainPositions: Map<string, OnChainPosition>): void {
  let nonZeroCount = 0;
  for (const [key, pos] of onChainPositions) {
    const normalized = normalizePosition(pos);
    const col = BigInt(normalized.collateralBalance || 0);
    const bor = BigInt(normalized.borrowBalance || 0);
    const sup = BigInt(normalized.supplyBalance || 0);
    if (col > 0n || bor > 0n || sup > 0n) {
      nonZeroCount++;
      console.log(`[positions-onchain] Position: ${key.slice(0, 20)}... col=${col}, bor=${bor}, sup=${sup}`);
    }
  }
  console.log(`[positions-onchain] Found ${nonZeroCount} non-zero positions from ${onChainPositions.size} markets`);
}

/** Merge on-chain positions (source of truth) with GraphQL fallback positions. */
function mergePositions(
  onChainPositions: Map<string, OnChainPosition>,
  graphQLPositions: MorphoPosition[],
  marketByKey: Map<string, MorphoMarket>,
): MorphoPosition[] {
  const merged = new Map<string, MorphoPosition>();

  for (const [uniqueKey, onChainPos] of onChainPositions) {
    const market = marketByKey.get(uniqueKey);
    if (!market) continue;
    const position = convertOnChainToPosition(onChainPos, market);
    if (position) merged.set(uniqueKey, position);
  }

  for (const gqlPos of graphQLPositions) {
    const uniqueKey = gqlPos.market.uniqueKey.toLowerCase();
    if (onChainPositions.has(uniqueKey)) continue; // An observed zero balance supersedes stale indexed data.
    if (gqlPos.collateral > 0 || gqlPos.borrowAssets > 0 || gqlPos.supplyAssets > 0) {
      merged.set(uniqueKey, gqlPos);
    }
  }

  return Array.from(merged.values());
}

// ============ Main Handler ============

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ chainId: string }> }
) {
  const { chainId: chainIdStr } = await params;
  const chainId = Number(chainIdStr);

  if (!/^\d+$/.test(chainIdStr) || !Number.isSafeInteger(chainId) || chainId <= 0) {
    return NextResponse.json({ error: "Invalid chainId" }, { status: 400 });
  }

  const userAddress = request.nextUrl.searchParams.get("user");
  if (!userAddress || !/^0x[0-9a-f]{40}$/i.test(userAddress)) {
    return NextResponse.json({ error: "Invalid user address" }, { status: 400 });
  }

  const debug = request.nextUrl.searchParams.get("debug") === "true";

  try {
    // Both discoveries are required: listed markets cover newly created positions,
    // while user positions include markets outside the listed set.
    const [markets, graphQLPositions] = await Promise.all([
      fetchMarkets(chainId),
      fetchGraphQLPositions(chainId, userAddress),
    ]);

    if (debug) {
      console.log(`[positions-onchain] Fetched ${markets.length} listed markets, ${graphQLPositions.length} GraphQL positions`);
    }

    const marketByKey = buildMarketLookup(markets, graphQLPositions);
    const allMarkets = Array.from(marketByKey.values());
    const onChainPositions = await fetchOnChainPositions(chainId, userAddress, allMarkets);

    if (debug) logDebugPositions(onChainPositions);

    const positions = mergePositions(onChainPositions, graphQLPositions, marketByKey);

    return NextResponse.json({
      userByAddress: {
        address: userAddress.toLowerCase(),
        marketPositions: positions,
      },
    });
  } catch (error) {
    console.error("[positions-onchain] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch positions" },
      { status: 502 }
    );
  }
}
