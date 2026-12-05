import { useMemo } from "react";
import { type Address, parseAbi } from "viem";
import { useQuery } from "@tanstack/react-query";
import { getContractAddress } from "~~/utils/constants/contracts";
import { usePublicClient, useReadContract } from "wagmi";
import { useDeployedContractInfo } from "~~/hooks/scaffold-eth/useDeployedContractInfo";

/**
 * Reserve configuration data for LTV calculations
 * This matches the struct returned by getReserveConfigs in our gateway contracts
 */
export interface ReserveConfig {
  token: Address;
  price: bigint;           // Price in base currency (8 decimals for Aave, varies for others)
  ltv: bigint;             // Loan-to-value in basis points (0-10000)
  liquidationThreshold: bigint; // Liquidation threshold in basis points
  decimals: number;
  usageAsCollateralEnabled?: boolean;
  borrowingEnabled?: boolean;
  isListed?: boolean;
}

/**
 * Predicted position metrics after an action
 */
export interface PredictedPosition {
  totalCollateralUsd: number;
  totalDebtUsd: number;
  currentLtv: number;           // Current LTV as percentage (0-100)
  maxLtv: number;               // Maximum LTV as percentage (0-100)
  liquidationThreshold: number; // Liquidation threshold as percentage (0-100)
  healthFactor: number;         // Health factor (>1 = safe)
  maxLeverage: number;          // Maximum safe leverage
  availableBorrowUsd: number;   // Additional borrow capacity in USD
}

/**
 * Calculate predicted position metrics from collateral and debt amounts
 */
export function calculatePredictedPosition(
  collaterals: { token: Address; amount: bigint; config: ReserveConfig }[],
  debts: { token: Address; amount: bigint; config: ReserveConfig }[],
  safetyBuffer = 0.90
): PredictedPosition {
  let totalCollateralUsd = 0;
  let totalDebtUsd = 0;
  let weightedLtv = 0;
  let weightedLiqThreshold = 0;

  // Calculate collateral values and weighted LTV
  for (const c of collaterals) {
    if (c.amount === 0n) continue;
    const valueUsd = Number(c.amount * c.config.price) / (10 ** c.config.decimals * 1e8); // Assuming 8 decimal price
    totalCollateralUsd += valueUsd;
    weightedLtv += valueUsd * Number(c.config.ltv);
    weightedLiqThreshold += valueUsd * Number(c.config.liquidationThreshold);
  }

  // Calculate debt values
  for (const d of debts) {
    if (d.amount === 0n) continue;
    const valueUsd = Number(d.amount * d.config.price) / (10 ** d.config.decimals * 1e8);
    totalDebtUsd += valueUsd;
  }

  // Calculate weighted averages
  const maxLtvBps = totalCollateralUsd > 0 ? weightedLtv / totalCollateralUsd : 0;
  const liqThresholdBps = totalCollateralUsd > 0 ? weightedLiqThreshold / totalCollateralUsd : 0;

  // Convert to percentages
  const maxLtv = maxLtvBps / 100; // 0-100%
  const liquidationThreshold = liqThresholdBps / 100;
  const currentLtv = totalCollateralUsd > 0 ? (totalDebtUsd / totalCollateralUsd) * 100 : 0;

  // Health factor
  const healthFactor = totalDebtUsd > 0 
    ? (totalCollateralUsd * (liquidationThreshold / 100)) / totalDebtUsd 
    : Infinity;

  // Max leverage: 1 / (1 - LTV) with safety buffer
  const effectiveLtv = (maxLtv / 100) * safetyBuffer;
  const maxLeverage = effectiveLtv >= 0.95 ? 2 : Math.min(1 / (1 - effectiveLtv), 10);

  // Available borrow capacity
  const maxBorrowUsd = totalCollateralUsd * (maxLtv / 100);
  const availableBorrowUsd = Math.max(0, maxBorrowUsd - totalDebtUsd);

  return {
    totalCollateralUsd,
    totalDebtUsd,
    currentLtv,
    maxLtv,
    liquidationThreshold,
    healthFactor,
    maxLeverage: Math.round(maxLeverage * 100) / 100,
    availableBorrowUsd,
  };
}

/**
 * Hook to fetch reserve configs for Aave tokens
 */
export function useAaveReserveConfigs(
  tokens: Address[],
  chainId?: number,
  enabled = true,
  contractName: "AaveGatewayView" | "SparkGatewayView" | "ZeroLendGatewayView" = "AaveGatewayView",
) {
  const { data: gatewayInfo } = useDeployedContractInfo({
    contractName,
    chainId: chainId,
  } as any);

  const { data, isLoading, error } = useReadContract({
    chainId,
    address: gatewayInfo?.address,
    abi: gatewayInfo?.abi,
    functionName: "getReserveConfigs",
    args: [tokens],
    query: {
      enabled: enabled && !!gatewayInfo?.address && tokens.length > 0,
    },
  });

  const configs = useMemo((): ReserveConfig[] => {
    if (!data || !Array.isArray(data)) return [];
    return (data as any[]).map((c: any) => ({
      token: c.token as Address,
      price: BigInt(c.price || 0),
      ltv: BigInt(c.ltv || 0),
      liquidationThreshold: BigInt(c.liquidationThreshold || 0),
      decimals: Number(c.decimals ?? 18),
      usageAsCollateralEnabled: c.usageAsCollateralEnabled,
      borrowingEnabled: c.borrowingEnabled,
    }));
  }, [data]);

  return { configs, isLoading, error };
}

/**
 * Hook to fetch reserve configs for Compound tokens
 */
export function useCompoundReserveConfigs(
  market: Address | undefined,
  chainId?: number,
  enabled = true
) {
  const { data: gatewayInfo } = useDeployedContractInfo({
    contractName: "CompoundGatewayView",
    chainId: chainId,
  } as any);

  const { data, isLoading, error } = useReadContract({
    chainId,
    address: gatewayInfo?.address,
    abi: gatewayInfo?.abi,
    functionName: "getReserveConfigs",
    args: market ? [market] : undefined,
    query: {
      enabled: enabled && !!gatewayInfo?.address && !!market,
    },
  });

  const configs = useMemo((): ReserveConfig[] => {
    if (!data || !Array.isArray(data)) return [];
    return (data as any[]).map((c: any) => ({
      token: c.token as Address,
      price: BigInt(c.price || 0),
      ltv: BigInt(c.ltv || 0),
      liquidationThreshold: BigInt(c.liquidationThreshold || 0),
      decimals: Number(c.decimals ?? 18),
    }));
  }, [data]);

  return { configs, isLoading, error };
}

/**
 * Hook to fetch reserve configs for Venus tokens
 */
export function useVenusReserveConfigs(
  chainId?: number,
  enabled = true
) {
  const { data: gatewayInfo } = useDeployedContractInfo({
    contractName: "VenusGatewayView",
    chainId: chainId,
  } as any);

  const { data, isLoading, error } = useReadContract({
    chainId,
    address: gatewayInfo?.address,
    abi: gatewayInfo?.abi,
    functionName: "getReserveConfigs",
    args: [],
    query: {
      enabled: enabled && !!gatewayInfo?.address,
    },
  });

  const configs = useMemo((): ReserveConfig[] => {
    if (!data || !Array.isArray(data)) return [];
    return (data as any[]).map((c: any) => ({
      token: c.token as Address,
      price: BigInt(c.price || 0),
      ltv: BigInt(c.ltv || 0),
      liquidationThreshold: BigInt(c.liquidationThreshold || 0),
      decimals: Number(c.decimals ?? 18),
      isListed: c.isListed,
    }));
  }, [data]);

  return { configs, isLoading, error };
}

/**
 * Universal hook that fetches reserve configs based on protocol
 */
export function useReserveConfigs(
  protocol: string,
  tokens: Address[],
  market?: Address,
  chainId?: number,
  enabled = true
) {
  const protocolLower = protocol.toLowerCase();

  // Determine which protocol hook to use
  const isAave = protocolLower.includes("aave") || protocolLower === "spark" || protocolLower === "zerolend";
  const isCompound = protocolLower.includes("compound");
  const isVenus = protocolLower.includes("venus");

  const view = protocolLower === "spark" ? "SparkGatewayView" : protocolLower === "zerolend" ? "ZeroLendGatewayView" : "AaveGatewayView";
  const aaveResult = useAaveReserveConfigs(tokens, chainId, enabled && isAave, view);
  const compoundResult = useCompoundReserveConfigs(market, chainId, enabled && isCompound);
  const venusResult = useVenusReserveConfigs(chainId, enabled && isVenus);

  if (isAave) return aaveResult;
  if (isCompound) return compoundResult;
  if (isVenus) return venusResult;

  // Default: return empty
  return { configs: [] as ReserveConfig[], isLoading: false, error: undefined };
}

/**
 * E-Mode category data (matches useAaveEMode)
 */
export interface EModeCategory {
  id: number;
  ltv: number; // in basis points
  liquidationThreshold: number; // in basis points
  liquidationBonus: number; // in basis points
  label: string;
  collateralBitmap?: bigint;
  borrowableBitmap?: bigint;
}

const poolAbi = parseAbi([
  "function getPool() view returns (address)",
  "function getUserEMode(address user) view returns (uint8)",
  // Reserve ID is the seventh static return word in the Aave V3 Pool's getReserveData struct.
  "function getReserveData(address asset) view returns (uint256,uint128,uint128,uint128,uint128,uint40,uint16)",
]);

type MultiplyEMode = { id: number; collateralEligible: boolean; debtEligible: boolean };
type CandidateLimits = { borrowBps: bigint; liquidationBps: bigint };

export function selectedReserveLimits(
  protocol: string,
  collateral: ReserveConfig | undefined,
  debt: ReserveConfig | undefined,
  mode: MultiplyEMode | undefined,
  category?: EModeCategory | null,
): CandidateLimits | undefined {
  if (!collateral || collateral.price <= 0n) return;
  let borrowBps = collateral.ltv;
  let liquidationBps = collateral.liquidationThreshold;
  if (protocol.includes("aave") || protocol === "spark" || protocol === "zerolend") {
    if (!mode || !debt?.borrowingEnabled || debt.price <= 0n) return;
    if (mode.id > 0) {
      if (!category || category.id !== mode.id || !mode.debtEligible) return;
      if (mode.collateralEligible) {
        borrowBps = BigInt(category.ltv);
        liquidationBps = BigInt(category.liquidationThreshold);
      }
    }
    if (!mode.collateralEligible && !collateral.usageAsCollateralEnabled) return;
  } else if (protocol.includes("venus") && (!collateral.isListed || !debt?.isListed || debt.price <= 0n)) return;
  if (borrowBps <= 0n || borrowBps > liquidationBps || liquidationBps > 10000n || borrowBps >= 10000n) return;
  return { borrowBps, liquidationBps };
}

export function useMultiplyReserveLimits(
  protocolName: string,
  collateral: Address | undefined,
  debt: Address | undefined,
  chainId: number,
  user: Address | undefined,
  enabled: boolean,
  category?: EModeCategory | null,
) {
  const protocol = protocolName.toLowerCase();
  const aave = protocol.includes("aave") || protocol === "spark" || protocol === "zerolend";
  const tokens = useMemo(() => [...new Set([collateral, debt].filter((token): token is Address => !!token))], [collateral, debt]);
  // The Compound gateway accepts the base (borrowed) token as its market identifier.
  const reserve = useReserveConfigs(protocol, tokens, debt, chainId, enabled);
  const client = usePublicClient({ chainId });
  const gateway = getContractAddress(chainId, protocol === "spark" ? "SparkGatewayWrite" : protocol === "zerolend" ? "ZeroLendGatewayWrite" : "AaveGatewayWrite");
  const mode = useQuery({
    queryKey: ["multiply-emode", chainId, gateway, user, collateral, debt, category?.id, String(category?.collateralBitmap), String(category?.borrowableBitmap)],
    enabled: enabled && aave && !!user && !!gateway && !!client && !!collateral && !!debt,
    staleTime: 0,
    refetchOnMount: true,
    queryFn: async (): Promise<MultiplyEMode> => {
      if (!client || !gateway || !user || !collateral || !debt) throw new Error("Missing lending market details.");
      const pool = await client.readContract({ address: gateway, abi: poolAbi, functionName: "getPool" });
      const id = Number(await client.readContract({ address: pool, abi: poolAbi, functionName: "getUserEMode", args: [user] }));
      if (id === 0 || !category || id !== category.id || category.collateralBitmap == null || category.borrowableBitmap == null)
        return { id, collateralEligible: false, debtEligible: false };
      const [collateralReserve, debtReserve] = await Promise.all([collateral, debt].map(token =>
        client.readContract({ address: pool, abi: poolAbi, functionName: "getReserveData", args: [token] }),
      ));
      return {
        id,
        collateralEligible: (category.collateralBitmap & (1n << BigInt(collateralReserve[6]))) !== 0n,
        debtEligible: (category.borrowableBitmap & (1n << BigInt(debtReserve[6]))) !== 0n,
      };
    },
  });
  const match = (token?: Address) => reserve.configs.find(c => c.token.toLowerCase() === token?.toLowerCase());
  return {
    limits: reserve.error || (aave && (mode.isError || mode.isFetching)) ? undefined : selectedReserveLimits(protocol, match(collateral), match(debt), mode.data, category),
    isLoading: reserve.isLoading || (aave && mode.isLoading),
  };
}
