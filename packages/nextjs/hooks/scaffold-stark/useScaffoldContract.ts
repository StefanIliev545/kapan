"use client";

import { useMemo } from "react";
import { useDeployedContractInfo } from "./useDeployedContractInfo";
import { useProvider } from "@starknet-react/core";
import { type Abi, Contract } from "starknet";
import { useAccount } from "~~/hooks/useAccount";
import type { ContractName } from "~~/utils/scaffold-stark/contract";

export const useScaffoldContract = <TContractName extends ContractName>({
  contractName,
}: {
  contractName: TContractName;
}) => {
  const { data: deployment, isLoading } = useDeployedContractInfo(contractName);
  const { provider } = useProvider();
  const { account } = useAccount();

  const contract = useMemo(() => {
    if (!deployment) return undefined;
    const instance = new Contract({
      abi: deployment.abi as Abi,
      address: deployment.address,
      providerOrAccount: account ?? provider,
    });
    const call = instance.call.bind(instance);
    instance.call = async (method, calldata, options) => {
      if (options?.parseResponse !== undefined) return call(method, calldata, options);
      try {
        return await call(method, calldata, { ...options, parseResponse: false });
      } catch {
        return call(method, calldata, options);
      }
    };
    return instance;
  }, [deployment, provider, account]);

  return { data: contract, isLoading };
};
