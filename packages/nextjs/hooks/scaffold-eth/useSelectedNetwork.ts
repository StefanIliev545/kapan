import scaffoldConfig from "~~/scaffold.config";
import { useGlobalState } from "~~/services/store/store";

export function useSelectedNetwork(chainId?: number) {
  const targetNetwork = useGlobalState(({ targetEVMNetwork }) => targetEVMNetwork);
  return scaffoldConfig.targetEVMNetworks.find(targetNetwork => targetNetwork.id === chainId) ?? targetNetwork;
}
