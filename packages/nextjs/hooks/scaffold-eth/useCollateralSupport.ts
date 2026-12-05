import { useMemo } from "react";
import { useScaffoldReadContract } from "./useScaffoldReadContract";
import { ContractName } from "~~/utils/scaffold-eth/contract";
import { getGatewayContractName } from "./gatewayContracts";

interface CollateralSupportResult {
  isLoading: boolean;
  supportedCollaterals: Record<string, boolean>; // Address -> supported mapping
}

/**
 * Hook to check which collaterals are supported in a target protocol
 * @param protocolName The target protocol name
 * @param marketAddress The market token address
 * @param collateralAddresses List of collateral addresses to check
 * @param enabled Whether the query should be enabled
 * @param chainId Optional chain ID to query on (defaults to connected chain)
 * @returns Object containing loading state and map of collateral addresses to support status
 */
export const useCollateralSupport = (
  protocolName: string,
  marketAddress: string,
  collateralAddresses: string[],
  enabled: boolean,
  chainId?: number,
): CollateralSupportResult => {
  // Get gateway contract name using shared utility
  const gatewayContractName = getGatewayContractName(protocolName);

  // Get all supported collaterals for the target protocol
  const { data: supportedCollateralsList, isLoading, isError } = useScaffoldReadContract({
    contractName: gatewayContractName as ContractName,
    functionName: "getSupportedCollaterals",
    args: [marketAddress],
    chainId: chainId as any,
    query: {
      enabled,
    },
  });

  const supportedCollaterals = useMemo((): Record<string, boolean> => {
    if (!enabled || isError || !supportedCollateralsList) return {};
    const supported = new Set(supportedCollateralsList.map((address: string) => address.toLowerCase()));
    return Object.fromEntries(collateralAddresses.map(address => [address.toLowerCase(), supported.has(address.toLowerCase())]));
  }, [enabled, isError, supportedCollateralsList, collateralAddresses]);

  return { isLoading, supportedCollaterals };
};
