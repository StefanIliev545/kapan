import type { NextRequest } from "next/server";
import { isAddress } from "viem";
import { serverAlchemyKey } from "~~/utils/server/alchemy";
import { UNISWAP_V4_CHAINS } from "~~/utils/uniswapV4";

const noStore = { "Cache-Control": "no-store" };
const unavailable = () =>
  Response.json({ error: "Uniswap V4 position discovery is unavailable" }, { status: 503, headers: noStore });

export async function GET(request: NextRequest) {
  const owner = request.nextUrl.searchParams.get("owner") || "";
  const chain = request.nextUrl.searchParams.get("chainId") || "";
  const config = UNISWAP_V4_CHAINS[Number(chain)];
  if (!/^[1-9]\d*$/.test(chain) || !config || !isAddress(owner, { strict: false }))
    return Response.json({ error: "Invalid wallet or chain" }, { status: 400 });
  const key = serverAlchemyKey();
  if (!key) return unavailable();
  const url = new URL(
    `https://${config.alchemyNetwork}.g.alchemy.com/nft/v3/${encodeURIComponent(key)}/getNFTsForOwner`,
  );
  url.searchParams.set("owner", owner);
  url.searchParams.append("contractAddresses[]", config.positionManager);
  url.searchParams.set("withMetadata", "false");
  url.searchParams.set("pageSize", "100");
  const tokenIds = new Set<string>();
  const cursors = new Set<string>();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
  try {
    for (let page = 0; page < 20; page++) {
      const response = await fetch(url, { cache: "no-store", signal, redirect: "error" });
      if (!response.ok) return unavailable();
      const body = await response.json();
      if (!Array.isArray(body?.ownedNfts)) return unavailable();
      for (const nft of body.ownedNfts) {
        if (typeof nft?.tokenId !== "string" || !/^(?:\d{1,78}|0x[\da-f]{1,64})$/i.test(nft.tokenId))
          return unavailable();
        tokenIds.add(BigInt(nft.tokenId).toString());
      }
      if (!body.pageKey) return Response.json({ tokenIds: [...tokenIds] }, { headers: noStore });
      if (typeof body.pageKey !== "string" || cursors.has(body.pageKey)) return unavailable();
      cursors.add(body.pageKey);
      url.searchParams.set("pageKey", body.pageKey);
    }
  } catch {
    request.signal.throwIfAborted();
  }
  return unavailable();
}
