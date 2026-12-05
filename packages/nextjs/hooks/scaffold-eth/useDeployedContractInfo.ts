import { useBytecode } from "wagmi";
import { useSelectedNetwork } from "./useSelectedNetwork";
import {
  Contract,
  ContractName,
  UseDeployedContractConfig,
  contracts,
} from "~~/utils/scaffold-eth/contract";

type DeployedContractData<TContractName extends ContractName> = {
  data: Contract<TContractName> | undefined;
  isLoading: boolean;
  isConfigured: boolean;
  isError: boolean;
};

/**
 * Gets the matching contract info for the provided contract name from the contracts present in deployedContracts.ts
 * and externalContracts.ts corresponding to targetNetworks configured in scaffold.config.ts
 */
export function useDeployedContractInfo<TContractName extends ContractName>(
  config: UseDeployedContractConfig<TContractName>,
): DeployedContractData<TContractName>;
/**
 * @deprecated Use object parameter version instead: useDeployedContractInfo({ contractName: "YourContract" })
 */
export function useDeployedContractInfo<TContractName extends ContractName>(
  contractName: TContractName,
): DeployedContractData<TContractName>;

export function useDeployedContractInfo<TContractName extends ContractName>(
  configOrName: UseDeployedContractConfig<TContractName> | TContractName,
): DeployedContractData<TContractName> {
  const finalConfig = typeof configOrName === "string" ? { contractName: configOrName } : configOrName;
  const { contractName, chainId } = finalConfig;
  const selectedNetwork = useSelectedNetwork(chainId);
  const deployedContract = chainId === undefined || chainId === selectedNetwork.id
    ? contracts?.[selectedNetwork.id]?.[contractName as ContractName] as Contract<TContractName> | undefined
    : undefined;
  const code = useBytecode({
    chainId: selectedNetwork.id,
    address: deployedContract?.address,
    query: { enabled: !!deployedContract, staleTime: 300_000 },
  });

  return {
    data: code.data && code.data !== "0x" ? deployedContract : undefined,
    isLoading: !!deployedContract && code.isLoading,
    isConfigured: !!deployedContract,
    isError: !!deployedContract && code.isError,
  };
}
