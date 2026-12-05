import { useMemo } from "react";
import { formatUnits, parseAbi, zeroAddress } from "viem";
import { useAccount, useReadContracts } from "wagmi";
import type { ProtocolPosition } from "~~/components/ProtocolView";
import type { SupplyPositionProps } from "~~/components/SupplyPosition";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { useProtocolTotalsFromPositions } from "~~/hooks/common";
import { filterPositionsByWalletStatus } from "~~/utils/tokenSymbols";

// ── Types ──────────────────────────────────────────────────────────

export interface VenusLendingResult {
  suppliedPositions: SupplyPositionProps[];
  borrowedPositions: ProtocolPosition[];
  forceShowAll: boolean;
  hasLoadedOnce: boolean;
  isLoading: boolean;
  /** Comptroller address for VenusMarketEntry (collateral toggle) */
  comptrollerAddress: string | undefined;
  /** vToken addresses for market-entry UI */
  vTokenByUnderlying: Map<string, string>;
  balancesComplete: boolean;
  readError: boolean;
}

// ── Constants ──────────────────────────────────────────────────────

/** Token address → display name and logo overrides */
const TOKEN_OVERRIDES: Record<string, { name: string; logo: string }> = {
  "0x70d95587d40A2caf56bd97485aB3Eec10Bee6336": { name: "gmWETH/USDC", logo: "/logos/gmweth.svg" },
  "0x47c031236e19d024b42f8AE6780E44A573170703": { name: "gmWBTC/USDC", logo: "/logos/gmbtc.svg" },
};

// ── Helpers ─────────────────────────────────────────────────────────

const vTokenAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function borrowBalanceStored(address) view returns (uint256)",
  "function exchangeRateStored() view returns (uint256)",
  "function interestRateModel() view returns (address)",
]);
const clockAbi = parseAbi([
  "function blocksOrSecondsPerYear() view returns (uint256)",
  "function blocksPerYear() view returns (uint256)",
]);

function dailyCompoundedApy(rate: bigint, slotsPerYear: bigint): number {
  return Math.expm1(365 * Math.log1p(Number(rate * slotsPerYear) / 1e18 / 365)) * 100;
}

function getTokenDisplay(tokenAddress: string, originalSymbol: string) {
  const override = TOKEN_OVERRIDES[tokenAddress];
  if (override) {
    return { displayName: override.name, logo: override.logo };
  }
  return { displayName: originalSymbol, logo: tokenNameToLogo(originalSymbol) };
}

// ── Hook ────────────────────────────────────────────────────────────

/** Reads wallet balances against the same ordered vTokens used for pricing and market controls. */
export function useVenusLendingPositions(chainId?: number): VenusLendingResult {
  const { address: connectedAddress } = useAccount();

  const { data: comptrollerAddress } = useScaffoldReadContract({
    contractName: "VenusGatewayView", functionName: "comptroller", chainId: chainId as any,
  });
  const isWalletConnected = !!connectedAddress;
  const forceShowAll = !isWalletConnected;
  const { data: marketDetails, isLoading: isLoadingMarkets, isError: marketsError } = useScaffoldReadContract({
    contractName: "VenusGatewayView", functionName: "getAllVenusMarkets", chainId: chainId as any,
  });
  const vTokens = marketDetails?.[0];
  const vTokenByUnderlying = useMemo(() => new Map(marketDetails?.[1].map((asset, i) =>
    [asset.toLowerCase(), marketDetails[0][i]])), [marketDetails]);

  // Read components directly: the gateway balance helper catches a vToken revert and returns zero.
  const balanceCalls = useMemo(() => !connectedAddress ? [] : (vTokens ?? []).flatMap(address => [
    { address, abi: vTokenAbi, functionName: "balanceOf" as const, args: [connectedAddress] as const, chainId },
    { address, abi: vTokenAbi, functionName: "exchangeRateStored" as const, chainId },
    { address, abi: vTokenAbi, functionName: "borrowBalanceStored" as const, args: [connectedAddress] as const, chainId },
  ]), [vTokens, connectedAddress, chainId]);
  const { data: balances, isLoading: isLoadingBalances, isError: balancesError } = useReadContracts({
    contracts: balanceCalls, query: { enabled: balanceCalls.length > 0 },
  });
  const { data: ratesData } = useScaffoldReadContract({
    contractName: "VenusGatewayView", functionName: "getMarketRates", args: [vTokens], chainId: chainId as any,
  });
  const { data: models } = useReadContracts({
    contracts: (vTokens ?? []).map(address => ({ address, abi: vTokenAbi, functionName: "interestRateModel" as const, chainId })),
    query: { enabled: !!vTokens?.length, staleTime: 300_000 },
  });
  const modelsToRead = useMemo(() => [...new Set(models?.flatMap(model => model.result ? [model.result] : []))], [models]);
  const { data: clocks } = useReadContracts({
    contracts: modelsToRead.flatMap(address => (["blocksOrSecondsPerYear", "blocksPerYear"] as const)
      .map(functionName => ({ address, abi: clockAbi, functionName, chainId }))),
    query: { enabled: modelsToRead.length > 0, staleTime: 300_000 },
  });
  const slotsByModel = useMemo(() => new Map(modelsToRead.map((model, i) =>
    [model, clocks?.[2 * i]?.result ?? clocks?.[2 * i + 1]?.result])), [modelsToRead, clocks]);

  const hasLoadedOnce = !!marketDetails && (!connectedAddress || !vTokens?.length || !!balances);
  const isLoading = isLoadingMarkets || isLoadingBalances;
  const { suppliedPositions, borrowedPositions, complete } = useMemo(() => {
    const supplied: SupplyPositionProps[] = [];
    const borrowed: ProtocolPosition[] = [];
    let complete = true;
    if (!marketDetails) return { suppliedPositions: supplied, borrowedPositions: borrowed, complete: false };
    const [vTokens, tokens, symbols, , decimals, prices] = marketDetails;
    for (let i = 0; i < vTokens.length; i++) {
      const symbol = symbols[i];
      const decimal = decimals[i];
      const tokenAddress = tokens[i];

      const shares = balances?.[3 * i]?.result as bigint | undefined;
      const exchangeRate = balances?.[3 * i + 1]?.result as bigint | undefined;
      const debt = balances?.[3 * i + 2]?.result as bigint | undefined;
      if (connectedAddress && (shares === undefined || debt === undefined || (shares > 0n && !exchangeRate))) complete = false;
      const holdsAssets = (shares ?? 0n) > 0n || (debt ?? 0n) > 0n;
      if (tokenAddress === zeroAddress || decimal > 36) {
        if (holdsAssets) complete = false;
        continue;
      }
      const { displayName, logo } = getTokenDisplay(tokenAddress, symbol);
      const model = models?.[i]?.result;
      const slots = model && slotsByModel.get(model);
      const ratesAvailable = !!slots && !!ratesData;
      const supplyAPY = ratesAvailable ? dailyCompoundedApy(ratesData[1][i], slots) : 0;
      const borrowApr = ratesAvailable ? Number(ratesData[2][i] * slots) / 1e16 : 0;
      const tokenPrice = Number(formatUnits(prices[i], 36 - decimal));
      if (holdsAssets && tokenPrice <= 0) complete = false;
      const supplyBalance = ((shares ?? 0n) * (exchangeRate ?? 0n)) / 10n ** 18n;
      const supplyUsdBalance = Number(formatUnits(supplyBalance, decimal)) * tokenPrice;
      const priceWith8Decimals = BigInt(Math.round(tokenPrice * 1e8));

      supplied.push({
        icon: logo,
        name: displayName,
        balance: supplyUsdBalance,
        tokenBalance: supplyBalance,
        currentRate: supplyAPY,
        rateUnavailable: !ratesAvailable,
        tokenAddress,
        tokenPrice: priceWith8Decimals,
        usdPrice: tokenPrice,
        tokenDecimals: Number(decimal),
        tokenSymbol: symbol,
        protocolName: "Venus",
        networkType: "evm",
      });

      // Borrow position
      const borrowBalance = debt ?? 0n;
      const borrowUsdBalance = Number(formatUnits(borrowBalance, decimal)) * tokenPrice;

      borrowed.push({
        icon: logo,
        name: displayName,
        balance: -borrowUsdBalance,
        tokenBalance: borrowBalance,
        currentRate: borrowApr,
        rateUnavailable: !ratesAvailable,
        tokenAddress,
        tokenPrice: priceWith8Decimals,
        usdPrice: tokenPrice,
        tokenDecimals: Number(decimal),
        tokenSymbol: symbol,
      });
    }

    return { suppliedPositions: supplied, borrowedPositions: borrowed, complete };
  }, [marketDetails, ratesData, balances, slotsByModel, models, connectedAddress]);

  const filteredSupplied = filterPositionsByWalletStatus(
    suppliedPositions as SupplyPositionProps[],
    isWalletConnected,
  );
  const filteredBorrowed = filterPositionsByWalletStatus(borrowedPositions, isWalletConnected);

  useProtocolTotalsFromPositions("Venus", filteredSupplied, filteredBorrowed, hasLoadedOnce, complete);

  return {
    suppliedPositions: filteredSupplied,
    borrowedPositions: filteredBorrowed,
    forceShowAll,
    hasLoadedOnce,
    isLoading,
    comptrollerAddress,
    vTokenByUnderlying,
    balancesComplete: complete,
    readError: marketsError || balancesError,
  };
}
