"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address, PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import type { UniswapPosition } from "~~/utils/uniswapMath";
import { fetchUniswapV3Positions, isUniswapV3Supported } from "~~/utils/uniswapV3";
import { fetchUniswapV4Positions, isUniswapV4Supported } from "~~/utils/uniswapV4";

export function isUniswapSupported(chainId: number) {
  return isUniswapV3Supported(chainId) || isUniswapV4Supported(chainId);
}

async function getV4Positions(client: PublicClient, chainId: number, owner: Address, signal: AbortSignal) {
  const params = new URLSearchParams({ chainId: String(chainId), owner });
  const response = await fetch(`/api/uniswap/v4-tokens?${params}`, { signal });
  if (!response.ok) throw new Error("Uniswap V4 discovery unavailable");
  const { tokenIds } = (await response.json()) as { tokenIds: string[] };
  return fetchUniswapV4Positions(
    client,
    chainId,
    tokenIds.map(id => BigInt(id)),
  );
}

export interface UseUniswapPositionsResult {
  positions: UniswapPosition[];
  isLoading: boolean;
  hasLoadedOnce: boolean;
  supported: boolean;
  unavailable?: string;
}

export function useUniswapPositions(chainId: number, user: string | undefined): UseUniswapPositionsResult {
  const client = usePublicClient({ chainId });
  const supported = isUniswapSupported(chainId);
  const { data, isLoading, isFetched } = useQuery({
    queryKey: ["uniswap-positions", chainId, user],
    queryFn: async ({ signal }) => {
      if (!client || !user) throw new Error("Missing chain or wallet");
      const pc = client as unknown as PublicClient;
      const owner = user as Address;
      const [v3, v4] = await Promise.allSettled([
        isUniswapV3Supported(chainId) ? fetchUniswapV3Positions(pc, chainId, owner) : [],
        isUniswapV4Supported(chainId) ? getV4Positions(pc, chainId, owner, signal) : [],
      ]);
      signal.throwIfAborted();
      const unavailable = [v3.status === "rejected" && "V3", v4.status === "rejected" && "V4"]
        .filter(Boolean)
        .join(" and ");
      const positions = [
        ...(v4.status === "fulfilled" ? v4.value : []),
        ...(v3.status === "fulfilled" ? v3.value : []),
      ];
      return { positions: positions.sort((a, b) => Number(a.closed) - Number(b.closed)), unavailable };
    },
    enabled: supported && !!client && !!user,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  return {
    positions: data?.positions ?? [],
    unavailable: data?.unavailable,
    isLoading,
    hasLoadedOnce: isFetched,
    supported,
  };
}
