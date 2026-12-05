import { serverAlchemyKey } from "~~/utils/server/alchemy";
import { orderManagers } from "./fillEvents";
import { createPublicClient, http } from "viem";
import { arbitrum, base, linea, mainnet, optimism, plasma } from "viem/chains";

const CHAINS = [mainnet, arbitrum, base, optimism, linea, plasma] as const;
const ALCHEMY_SUBDOMAINS: Record<number, string> = {
  1: "eth-mainnet",
  42161: "arb-mainnet",
  8453: "base-mainnet",
  10: "opt-mainnet",
  59144: "linea-mainnet",
};

export function orderNetwork(chainId: number) {
  return CHAINS.find(chain => chain.id === chainId && orderManagers(chainId).length);
}

export function orderRpcClient(chainId: number) {
  const chain = orderNetwork(chainId);
  if (!chain) throw new Error("Unsupported order network.");
  const key = serverAlchemyKey();
  const url =
    key && ALCHEMY_SUBDOMAINS[chainId] ? `https://${ALCHEMY_SUBDOMAINS[chainId]}.g.alchemy.com/v2/${key}` : undefined;
  return createPublicClient({ chain, transport: http(url, { retryCount: 1, timeout: 5000 }) });
}
