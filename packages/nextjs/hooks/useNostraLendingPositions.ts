import { useCallback, useMemo } from "react";
import { useScaffoldReadContract } from "./scaffold-stark";
import { computeUsdValue, toHexAddress } from "./useProtocolPositions";
import type { ProtocolPosition } from "~~/components/ProtocolView";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { resolveTokenDisplayName } from "~~/contracts/tokenNameFallbacks";
import { useAccount } from "~~/hooks/useAccount";
import { useNostraAssets } from "~~/hooks/useNostraAssets";

type ParsedPosition = {
  debtBalance: bigint;
  collateralBalance: bigint;
};

const parseUserPositions = (positions: unknown): Record<string, ParsedPosition> => {
  if (!positions) return {};

  const entries = Array.isArray(positions)
    ? positions
    : typeof positions === "object"
      ? Object.values(positions as Record<string, unknown>)
      : [];

  return entries.reduce<Record<string, ParsedPosition>>((acc, entry) => {
    if (!entry) return acc;

    let addressRaw: unknown;
    let debtRaw: unknown;
    let collateralRaw: unknown;

    if (Array.isArray(entry)) {
      if (entry.length < 4) return acc;
      [addressRaw, , debtRaw, collateralRaw] = entry;
    } else if (typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      addressRaw = obj[0] ?? obj["0"] ?? obj.address;
      debtRaw = obj[2] ?? obj["2"] ?? obj.debt_balance;
      collateralRaw = obj[3] ?? obj["3"] ?? obj.collateral_balance;
    } else {
      return acc;
    }

    if (typeof addressRaw !== "bigint" || typeof debtRaw !== "bigint" || typeof collateralRaw !== "bigint") {
      return acc;
    }

    acc[toHexAddress(addressRaw)] = {
      debtBalance: debtRaw,
      collateralBalance: collateralRaw,
    };

    return acc;
  }, {});
};

export const useNostraLendingPositions = () => {
  const { viewingAddress } = useAccount();

  const {
    assets,
    rateMap,
    priceMap,
    decimalsMap,
    isLoading: isLoadingAssets,
    assetInfoLoaded,
    error: assetError,
    retry: retryAssets,
  } = useNostraAssets();

  const userPositionsQuery = useScaffoldReadContract({
    contractName: "NostraGateway",
    functionName: "get_user_positions",
    args: [viewingAddress],
    enabled: !!viewingAddress,
    refetchInterval: 10000,
  });

  const positionMap = useMemo(() => parseUserPositions(userPositionsQuery.data), [userPositionsQuery.data]);

  const { suppliedPositions, borrowedPositions } = useMemo(() => {
    const supplied: ProtocolPosition[] = [];
    const borrowed: ProtocolPosition[] = [];

    assets.forEach(asset => {
      const { address: tokenAddress, symbol: rawSymbol } = asset;
      const decimals = decimalsMap[tokenAddress];
      if (decimals === undefined) {
        return;
      }
      // Canonical resolver: override > on-chain > fallback > "UNKNOWN".
      // Also guards against downstream BigInt("0x") crashes in positionToStarknetToken.
      const symbol = resolveTokenDisplayName(rawSymbol, tokenAddress);
      const position = positionMap[tokenAddress];
      const debtBalance = position?.debtBalance ?? 0n;
      const collateralBalance = position?.collateralBalance ?? 0n;
      const rates = rateMap[tokenAddress];
      const priceWithEightDecimals = priceMap[tokenAddress] ?? 0n;

      const supplyAPY = rates?.supplyAPY ?? 0;
      const borrowAPR = rates?.borrowAPR ?? 0;

      const suppliedValue = computeUsdValue(collateralBalance, decimals, priceWithEightDecimals);
      const borrowedValue = computeUsdValue(debtBalance, decimals, priceWithEightDecimals);

      supplied.push({
        icon: tokenNameToLogo(symbol.toLowerCase()),
        name: symbol,
        balance: suppliedValue,
        tokenBalance: collateralBalance,
        currentRate: supplyAPY,
        tokenAddress,
        tokenDecimals: decimals,
        tokenPrice: priceWithEightDecimals,
        tokenSymbol: symbol,
      });

      borrowed.push({
        icon: tokenNameToLogo(symbol.toLowerCase()),
        name: symbol,
        balance: -borrowedValue,
        tokenBalance: debtBalance,
        currentRate: borrowAPR,
        tokenAddress,
        tokenDecimals: decimals,
        tokenPrice: priceWithEightDecimals,
        tokenSymbol: symbol,
      });
    });

    return { suppliedPositions: supplied, borrowedPositions: borrowed };
  }, [assets, positionMap, rateMap, priceMap, decimalsMap]);

  const isLoading = isLoadingAssets || userPositionsQuery.isLoading;

  // The gateway returns one tuple per supported asset (including zero balances).
  // A positive balance requires both decimals and a price before it can enter USD totals.
  const positionsRead =
    Array.isArray(userPositionsQuery.data) && userPositionsQuery.data.length === Object.keys(positionMap).length;
  const complete =
    !!viewingAddress &&
    assetInfoLoaded &&
    positionsRead &&
    assets.length === Object.keys(positionMap).length &&
    assets.every(({ address }) => {
      const row = positionMap[address];
      return (
        row &&
        ((row.debtBalance === 0n && row.collateralBalance === 0n) ||
          (decimalsMap[address] !== undefined && priceMap[address] > 0n))
      );
    });
  const { refetch: refetchPositions } = userPositionsQuery;
  const retry = useCallback(() => {
    retryAssets();
    if (viewingAddress) void refetchPositions();
  }, [retryAssets, viewingAddress, refetchPositions]);
  return {
    suppliedPositions,
    borrowedPositions,
    isLoading,
    hasLoadedOnce: complete,
    error:
      assetError ??
      userPositionsQuery.error ??
      (positionsRead && !isLoading && !complete && viewingAddress
        ? new Error("Missing Nostra balances or prices.")
        : null),
    retry,
    isUpdating: userPositionsQuery.isFetching && !isLoading,
    refetchPositions: userPositionsQuery.refetch,
  };
};

export type UseNostraLendingPositionsResult = ReturnType<typeof useNostraLendingPositions>;
