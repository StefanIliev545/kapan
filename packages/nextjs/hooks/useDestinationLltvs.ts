import { useMemo } from "react";
import { parseAbi, type Address } from "viem";
import { useReadContracts } from "wagmi";
import { useAaveReserveConfigs, useReserveConfigs } from "~~/hooks/usePredictiveLtv";
import { addrKey } from "~~/utils/address";
import type { LltvBpsByToken } from "~~/utils/refinanceHealth";

const EULER_LIQUIDATION_LTV_ABI = parseAbi(["function LTVLiquidation(address collateral) view returns (uint16)"]);

interface UseDestinationLltvsParams {
  /** Destination protocol as named in useMovePositionData, e.g. "Aave V3" */
  protocol: string;
  collateralAddresses: string[];
  /** The debt being moved. Also identifies the Compound market. */
  debtToken: string;
  chainId?: number;
  /** Selected Morpho market; its LLTV applies to its single collateral */
  morphoMarket?: { lltv: string; collateralAsset: { address: string } | null } | null;
  /**
   * Euler vaults per collateral token, as built by RefinanceModalEvm (EulerVaultContextForEncoding in
   * utils/v2/instructionHelpers.ts). An entry that lists several collateral vaults can't be matched to
   * its token, so that token is left out rather than guessed.
   */
  eulerVaults?: Record<string, { borrowVault: string; collateralVault: string | string[] }>;
  enabled?: boolean;
}

/**
 * Liquidation LTVs the destination protocol applies to the given collaterals.
 * Tokens whose limit isn't known (still loading, not listed, read failed) are left out.
 *
 * TODO: Aave and Spark use the reserve's base threshold. If the user has an E-Mode active the real
 * threshold is usually higher; see useAaveEMode / useSparkEMode in hooks/useAaveEMode.ts.
 */
export function useDestinationLltvs({
  protocol,
  collateralAddresses,
  debtToken,
  chainId,
  morphoMarket,
  eulerVaults,
  enabled = true,
}: UseDestinationLltvsParams): LltvBpsByToken {
  const name = protocol.toLowerCase();
  const isMorpho = name.includes("morpho");
  const isEuler = name.includes("euler");
  const isSpark = name.includes("spark");

  const tokens = useMemo(() => collateralAddresses.map(a => a as Address), [collateralAddresses]);

  const pooled = useReserveConfigs(protocol, tokens, debtToken as Address, chainId, enabled);
  // Spark is an Aave fork with its own gateway, which useReserveConfigs doesn't cover
  const spark = useAaveReserveConfigs(tokens, chainId, enabled && isSpark, "SparkGatewayView");

  const eulerEntries = useMemo(() => {
    if (!isEuler) return [];
    return Object.entries(eulerVaults ?? {}).flatMap(([token, v]) =>
      typeof v.collateralVault === "string"
        ? [{ token, borrowVault: v.borrowVault, collateralVault: v.collateralVault }]
        : [],
    );
  }, [isEuler, eulerVaults]);
  const { data: eulerLtvs } = useReadContracts({
    contracts: eulerEntries.map(v => ({
      address: v.borrowVault as Address,
      abi: EULER_LIQUIDATION_LTV_ABI,
      functionName: "LTVLiquidation" as const,
      args: [v.collateralVault as Address] as const,
      chainId,
    })),
    query: { enabled: enabled && eulerEntries.length > 0 },
  });

  return useMemo(() => {
    const out: LltvBpsByToken = {};

    if (isMorpho) {
      if (morphoMarket?.collateralAsset) {
        // 18-decimal fraction to basis points
        out[addrKey(morphoMarket.collateralAsset.address)] = Number(BigInt(morphoMarket.lltv) / 10n ** 14n);
      }
      return out;
    }

    if (isEuler) {
      eulerEntries.forEach(({ token }, i) => {
        const result = eulerLtvs?.[i];
        if (result?.status === "success") out[addrKey(token)] = Number(result.result);
      });
      return out;
    }

    for (const config of isSpark ? spark.configs : pooled.configs) {
      if (config.liquidationThreshold > 0n) out[addrKey(config.token)] = Number(config.liquidationThreshold);
    }
    return out;
  }, [isMorpho, isEuler, isSpark, morphoMarket, eulerEntries, eulerLtvs, spark.configs, pooled.configs]);
}
