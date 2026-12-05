import { useMemo } from "react";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import type { ProtocolPosition } from "~~/components/ProtocolView";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { useProtocolTotalsFromPositions } from "~~/hooks/common";
import { SECONDS_PER_YEAR } from "~~/utils/protocolRates";
import { filterPositionsByWalletStatus } from "~~/utils/tokenSymbols";

// ── Types ──────────────────────────────────────────────────────────

export type AaveLikeViewContractName = "AaveGatewayView" | "ZeroLendGatewayView" | "SparkGatewayView";

/**
 * Result from the useAaveLikeLendingPositions hook.
 */
export interface AaveLikePositionsResult {
  /** All supplied positions (filtered by wallet status) */
  suppliedPositions: ProtocolPosition[];
  /** All borrowed positions (filtered by wallet status) */
  borrowedPositions: ProtocolPosition[];
  /** Show all markets when wallet is not connected */
  forceShowAll: boolean;
  /** Whether data has been loaded at least once */
  hasLoadedOnce: boolean;
  balancesComplete: boolean;
  readError: boolean;
}

// ── Hook ────────────────────────────────────────────────────────────

/**
 * Data-fetching hook for Aave-like protocols (Aave, Spark, ZeroLend).
 *
 * Calls `getAllTokensInfo` on the specified gateway view contract and
 * transforms the result into ProtocolPosition arrays.
 *
 * Extracted from the AaveLike render-prop component to allow use in
 * the topology-based protocol views.
 */
export function useAaveLikeLendingPositions(
  contractName: AaveLikeViewContractName,
  chainId?: number,
): AaveLikePositionsResult {
  const { address: connectedAddress } = useAccount();

  const isWalletConnected = !!connectedAddress;
  const forceShowAll = !isWalletConnected;
  const { data: allTokensInfo, isError } = useScaffoldReadContract({
    contractName,
    functionName: "getAllTokensInfo",
    args: [connectedAddress ?? "0x0000000000000000000000000000000000000001"],
    chainId: chainId as any,
  });
  const hasLoadedOnce = allTokensInfo !== undefined;
  // Aggregate positions from the returned tokens
  const { suppliedPositions, borrowedPositions, complete } = useMemo(() => {
    const supplied: ProtocolPosition[] = [];
    const borrowed: ProtocolPosition[] = [];

    let complete = true;
    if (!allTokensInfo) return { suppliedPositions: supplied, borrowedPositions: borrowed, complete: false };

    allTokensInfo.forEach(token => {
      const decimals = Number(token.decimals);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
        if (token.balance > 0n || token.borrowBalance > 0n) complete = false;
        return;
      }
      if ((token.balance > 0n || token.borrowBalance > 0n) && token.price === 0n) complete = false;

      const nominalSupply = Number(token.supplyRate) / 1e27;
      const supplyAPY = 100 * Math.expm1(SECONDS_PER_YEAR * Math.log1p(nominalSupply / SECONDS_PER_YEAR));
      const borrowApr = Number(token.borrowRate) / 1e25;
      const tokenPrice = Number(formatUnits(token.price, 8));

      // Supply position
      const supplyBalance = isWalletConnected && token.balance ? Number(formatUnits(token.balance, decimals)) : 0;
      const supplyUsdBalance = supplyBalance * tokenPrice;
      supplied.push({
        icon: tokenNameToLogo(token.symbol),
        name: token.symbol,
        balance: supplyUsdBalance,
        tokenBalance: isWalletConnected ? token.balance : 0n,
        currentRate: supplyAPY,
        tokenAddress: token.token,
        tokenPrice: token.price,
        usdPrice: tokenPrice,
        tokenDecimals: decimals,
        tokenSymbol: token.symbol,
      });

      // Borrow position
      const borrowBalance = isWalletConnected && token.borrowBalance ? Number(formatUnits(token.borrowBalance, decimals)) : 0;
      const borrowUsdBalance = borrowBalance * tokenPrice;
      borrowed.push({
        icon: tokenNameToLogo(token.symbol),
        name: token.symbol,
        balance: -borrowUsdBalance,
        tokenBalance: isWalletConnected ? token.borrowBalance : 0n,
        currentRate: borrowApr,
        tokenAddress: token.token,
        tokenPrice: token.price,
        usdPrice: tokenPrice,
        tokenDecimals: decimals,
        tokenSymbol: token.symbol,
      });
    });

    return { suppliedPositions: supplied, borrowedPositions: borrowed, complete };
  }, [allTokensInfo, isWalletConnected]);

  const filteredSupplied = filterPositionsByWalletStatus(suppliedPositions, isWalletConnected);
  const filteredBorrowed = filterPositionsByWalletStatus(borrowedPositions, isWalletConnected);

  // Derive protocol name from contract name for global totals
  const protocolName = contractName === "ZeroLendGatewayView" ? "ZeroLend"
    : contractName === "SparkGatewayView" ? "Spark"
    : "Aave";

  // Report totals to global state
  useProtocolTotalsFromPositions(
    protocolName,
    filteredSupplied,
    filteredBorrowed,
    hasLoadedOnce,
    complete,
  );

  return {
    suppliedPositions: filteredSupplied,
    borrowedPositions: filteredBorrowed,
    forceShowAll,
    balancesComplete: complete,
    readError: isError,
    hasLoadedOnce,
  };
}
