import { useCallback, useEffect, useMemo, useRef } from "react";
import { useDeployedContractInfo, useStarkBlockNumber } from "./scaffold-stark";
import { type PositionTuple, normalizePrice, parsePositionTuples, toHexAddress } from "./useProtocolPositions/utils";
import { useContract, useNetwork } from "@starknet-react/core";
import { type UseQueryResult, useQueries, useQueryClient } from "@tanstack/react-query";
import { BlockTag } from "starknet";

const WINDOW = 2;

export function hasUnpricedVesuBalance(
  positions: PositionTuple[],
  assets: ReadonlyMap<string, { price: { value: bigint; is_valid: boolean } }>,
) {
  const hasPrice = (address: bigint) => {
    const asset = assets.get(toHexAddress(address));
    return asset !== undefined && normalizePrice(asset.price) > 0n;
  };
  return positions.some(
    ([collateral, debt, amounts]) =>
      (amounts.collateral_amount > 0n && !hasPrice(collateral)) || (amounts.nominal_debt > 0n && !hasPrice(debt)),
  );
}

function mergePages(pages: UseQueryResult<PositionTuple[]>[]) {
  return {
    mergedUserPositions: pages.flatMap(page => page.data ?? []),
    complete: pages.every(page => page.data !== undefined),
    pending: pages.some(page => page.isPending && !page.error),
    refreshing: pages.some(page => page.isFetching),
    positionsError: pages.find(page => page.error)?.error,
  };
}

export function useVesuPositionPages(
  contractName: "VesuGateway" | "VesuGatewayV2",
  userAddress: string | undefined,
  pool: string | bigint,
  collateralCount: number | undefined,
) {
  const { chain } = useNetwork();
  const { data: deployment } = useDeployedContractInfo(contractName);
  const { contract } = useContract({ abi: deployment?.abi, address: deployment?.address });
  const client = useQueryClient();
  const block = useStarkBlockNumber();
  const scope = useMemo(
    () => ["vesu-positions", String(chain.id), deployment?.address, userAddress, String(pool)] as const,
    [chain.id, deployment?.address, userAddress, pool],
  );
  const ready = Boolean(userAddress && contract && collateralCount !== undefined);

  // The installed QueriesObserver memoizes by combine function before committing
  // new observers. Bind it to the request scope so a first render never reuses a previous wallet's rows.
  const combine = useCallback(
    (pages: UseQueryResult<PositionTuple[]>[]) => ({
      ...mergePages(pages),
      scope,
      collateralCount,
      ready,
    }),
    [scope, collateralCount, ready],
  );

  // The range indexes collateral assets. Keep each call within the existing two-asset
  // execution budget, and include the final (possibly single-asset) window.
  const result = useQueries({
    queries: Array.from({ length: ready ? Math.ceil((collateralCount ?? 0) / WINDOW) : 0 }, (_, index) => {
      const start = index * WINDOW;
      const end = Math.min(start + WINDOW, collateralCount ?? 0);
      return {
        queryKey: [...scope, start, end],
        staleTime: 30_000,
        gcTime: 15 * 60 * 1000,
        refetchOnWindowFocus: false,
        queryFn: async () => {
          if (!contract || !userAddress) throw new Error("The Vesu gateway is unavailable.");
          const raw = await contract.call("get_all_positions_range", [userAddress, pool, start, end], {
            blockIdentifier: BlockTag.LATEST,
            parseResponse: true,
          });
          const parsed = parsePositionTuples(raw);
          if (!raw || typeof raw !== "object" || parsed.length !== Object.values(raw).length) {
            throw new Error("The Vesu gateway returned incomplete position data.");
          }
          return parsed;
        },
      };
    }),
    combine,
  });
  const refetchPositions = useCallback(() => {
    if (ready) void client.invalidateQueries({ queryKey: scope }, { cancelRefetch: false });
  }, [ready, client, scope]);
  const lastBlock = useRef(block);
  useEffect(() => {
    if (block !== undefined && lastBlock.current !== block) refetchPositions();
    lastBlock.current = block;
  }, [block, refetchPositions]);
  const hasLoadedOnce = ready && result.complete;
  return {
    mergedUserPositions: result.mergedUserPositions,
    hasLoadedOnce,
    isLoadingPositions: !!userAddress && (!ready || result.pending),
    isUpdating: hasLoadedOnce && result.refreshing,
    positionsError: result.positionsError,
    refetchPositions,
  };
}
