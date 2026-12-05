import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, Address } from "viem";
import { arbitrum } from "viem/chains";
import { getAlchemixMarkets } from "~~/utils/alchemix/markets";
import { serverAlchemyKey } from "~~/utils/server/alchemy";

/**
 * Server-side computation of MYT (Morpho V2 Vault) yield for each Alchemix market on a chain.
 *
 * Method
 * ------
 * The MYT is ERC4626. Its share-price grows monotonically with strategy yield, so we sample
 * `convertToAssets(1e18)` at TWO block heights — the latest finalized block, and a block
 * approximately 7 days ago — and back out the realized APY:
 *
 *   APY = (currentAssets / pastAssets)^(SECONDS_PER_YEAR / actualSeconds) − 1
 *
 * This is real on-chain data, no third-party API dependency. Only measured samples appear in the response.
 *
 * Cache: 5 min via Next.js route segment config below — APYs don't change minute-to-minute.
 */

// Cache server-side for 60s during the early-launch period when vault rates are still
// settling. Bump back up to 300s once the data stabilizes.
export const revalidate = 60;

const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

/**
 * Sample windows tried in order from longest to shortest. Alchemix V3 just launched, so the
 * MYTs are days-old at most — a 7-day window will revert at the past block before the contract
 * exists. We progressively shorten until we find a window that lands inside the vault's deploy
 * history. Anything ≥ 1 hour gives meaningful APY math; below that the noise dominates.
 */
const SAMPLE_WINDOW_SECONDS_LIST = [
  7 * 24 * 60 * 60,
  3 * 24 * 60 * 60,
  1 * 24 * 60 * 60,
  12 * 60 * 60,
  6 * 60 * 60,
  1 * 60 * 60,
] as const;

const ERC4626_ABI = [
  {
    name: "convertToAssets",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "shares", type: "uint256" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

interface VaultYield {
  vaultAddress: string;
  netApyPct: number;
  totalAssets: string | null;
  windowSeconds?: number;
}

type VaultYieldMap = Record<string, VaultYield>;

export async function GET(_req: NextRequest, ctx: { params: Promise<{ chainId: string }> }) {
  const { chainId: chainIdRaw } = await ctx.params;
  const chainId = Number(chainIdRaw);

  const markets = getAlchemixMarkets(chainId);
  if (chainId !== arbitrum.id || markets.length === 0) {
    return NextResponse.json({ yields: {} satisfies VaultYieldMap });
  }

  const key = serverAlchemyKey();
  const url = key ? `https://arb-mainnet.g.alchemy.com/v2/${key}` : undefined;
  const client = createPublicClient({
    chain: arbitrum,
    transport: http(url, { retryCount: 0, timeout: 5000 }),
  });

  // Markets only land in `map` when the on-chain rate sample succeeds. Anything missing from
  // the response has no measured APY.
  const map: VaultYieldMap = {};

  try {
    const latestBlock = await client.getBlock({ blockTag: "latest" });
    const latestNumber = latestBlock.number;
    const latestTimestamp = Number(latestBlock.timestamp);
    const ONE_SHARE = 10n ** 18n;

    // Read current share-price once per market (independent of past-block sampling). If even
    // the current read reverts, the address isn't a vault we can read — fail open.
    const currentAssetsByMarketId = await Promise.all(
      markets.map(async m => {
        try {
          return await client.readContract({
            address: m.myt as Address,
            abi: ERC4626_ABI,
            functionName: "convertToAssets",
            args: [ONE_SHARE],
            blockNumber: latestNumber,
          });
        } catch {
          return null;
        }
      }),
    );

    // Try sample windows from longest to shortest. The first window where BOTH the past block
    // exists AND the per-market `convertToAssets` reads succeed is what we use. We bail out of
    // the inner loop as soon as we have valid past-readings for every market that had a current
    // reading. This is N markets × W windows worth of RPC calls in the worst case (rare).
    for (const windowSec of SAMPLE_WINDOW_SECONDS_LIST) {
      // Conservative back-walk assuming Arbitrum @ ~4 blocks/sec — actual delta is verified via
      // the past block's timestamp before computing APY.
      const blocksToWalkBack = BigInt(windowSec * 4);
      const pastNumber = latestNumber > blocksToWalkBack ? latestNumber - blocksToWalkBack : 1n;

      let pastTimestamp: number;
      try {
        const pastBlock = await client.getBlock({ blockNumber: pastNumber });
        pastTimestamp = Number(pastBlock.timestamp);
      } catch {
        continue; // past block doesn't exist (very early chain history) — try a shorter window
      }

      const actualWindowSeconds = latestTimestamp - pastTimestamp;
      if (actualWindowSeconds <= 0) continue;

      let allMarketsResolved = true;
      await Promise.all(
        markets.map(async (m, i) => {
          // Skip markets we've already filled in a longer window pass.
          if (map[m.myt.toLowerCase()]) return;

          const currentAssets = currentAssetsByMarketId[i];
          if (currentAssets === null) {
            allMarketsResolved = false;
            return; // current read failed, can't compute APY at all
          }

          let pastAssets: bigint;
          try {
            pastAssets = await client.readContract({
              address: m.myt as Address,
              abi: ERC4626_ABI,
              functionName: "convertToAssets",
              args: [ONE_SHARE],
              blockNumber: pastNumber,
            });
          } catch {
            allMarketsResolved = false; // vault not deployed at past block — try shorter window
            return;
          }

          const cur = Number(currentAssets);
          const past = Number(pastAssets);
          if (past <= 0 || cur <= 0 || cur < past) {
            // Vault was deployed but rate hasn't moved (or moved backward — possible during a
            // strategy rebalance settlement). Skip this window and try a shorter one.
            allMarketsResolved = false;
            return;
          }

          const ratio = cur / past;
          const annualized = Math.pow(ratio, SECONDS_PER_YEAR / actualWindowSeconds) - 1;
          const apyPct = annualized * 100;

          if (apyPct < 0.01 || apyPct > 200) {
            allMarketsResolved = false;
            return;
          }

          map[m.myt.toLowerCase()] = {
            vaultAddress: m.myt.toLowerCase(),
            netApyPct: apyPct,
            totalAssets: currentAssets.toString(),
            windowSeconds: actualWindowSeconds,
          };
        }),
      );

      if (allMarketsResolved) break;
    }
  } catch {
    // Provider errors can contain credential-bearing RPC URLs.
  }

  if (!Object.keys(map).length) {
    return NextResponse.json({ yields: {}, error: "Historical vault yields are unavailable" }, { status: 503 });
  }
  return NextResponse.json({ yields: map });
}
