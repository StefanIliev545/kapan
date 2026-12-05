import { z } from "zod";

export const bridgeWallet = z
  .string()
  .regex(/^0x[\da-f]{40}$/i)
  .transform(value => value.toLowerCase());
export const bridgeTxHash = z
  .string()
  .regex(/^0x[\da-f]{64}$/i)
  .transform(value => value.toLowerCase());
const chain = z.number().int().positive().max(2147483647);
export const bridgeIdentity = z.object({
  userAddress: bridgeWallet,
  sendingTxHash: bridgeTxHash,
  fromChainId: chain,
  toChainId: chain,
});
export type BridgeIdentity = z.infer<typeof bridgeIdentity>;

export function bridgeKey(entry: { fromChainId: number; sendingTxHash?: string | null; routeId?: string }) {
  return entry.sendingTxHash ? `tx:${entry.fromChainId}:${entry.sendingTxHash.toLowerCase()}` : (entry.routeId ?? "");
}
