import { createHash } from "node:crypto";
import { formatUnits } from "viem";
import { z } from "zod";
import { bridges, getDb } from "~~/lib/db";
import { type BridgeIdentity, bridgeKey, bridgeTxHash, bridgeWallet } from "~~/utils/bridgeIdentity";

// Legacy inserts always received a database-generated v4 primary key, even if a caller
// supplied today's route-key format. Only a verified server write generates this v8 UUID.
export function verifiedBridgeId(key: string) {
  const bytes = createHash("sha256").update(`kapan-bridge-v1/${key}`).digest();
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const amount = z.string().regex(/^\d{1,78}$/);
const usd = z
  .string()
  .regex(/^\d{1,78}(\.\d{1,40})?$/)
  .optional()
  .catch(undefined);
const transfer = z.object({
  chainId: z.number().int().positive(),
  txHash: bridgeTxHash,
  amount,
  amountUSD: usd,
  token: z.object({ decimals: z.number().int().min(0).max(255), symbol: z.string().trim().min(1).max(64) }),
  timestamp: z.number().int().positive().max(253402300799).optional(),
});
const fullStatus = z.object({
  status: z.enum(["DONE", "FAILED"]),
  substatus: z.string().optional(),
  metadata: z.object({ integrator: z.literal("kapan-finance") }),
  fromAddress: bridgeWallet,
  sending: transfer,
  receiving: transfer,
});

export async function syncBridge(identity: BridgeIdentity, signal: AbortSignal) {
  const url = new URL("https://li.quest/v1/status");
  url.search = new URLSearchParams({
    txHash: identity.sendingTxHash,
    fromChain: String(identity.fromChainId),
    toChain: String(identity.toChainId),
  }).toString();
  let payload: unknown;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) return Response.json({ verified: false }, { status: 202 });
    payload = await response.json();
  } catch {
    return Response.json({ verified: false }, { status: 202 });
  }
  const result = fullStatus.safeParse(payload);
  if (!result.success) return Response.json({ verified: false }, { status: 202 });
  const { sending, receiving, fromAddress, status, substatus } = result.data;
  if (
    sending.txHash !== identity.sendingTxHash ||
    fromAddress !== identity.userAddress ||
    sending.chainId !== identity.fromChainId ||
    receiving.chainId !== identity.toChainId
  ) {
    return Response.json({ error: "Transfer does not match the requested wallet and chains" }, { status: 409 });
  }
  const routeId = bridgeKey(identity);
  const verified = {
    routeId,
    id: verifiedBridgeId(routeId),
    userAddress: fromAddress,
    fromChainId: sending.chainId,
    toChainId: receiving.chainId,
    fromTokenSymbol: sending.token.symbol,
    toTokenSymbol: receiving.token.symbol,
    sendingTxHash: sending.txHash,
    receivingTxHash: receiving.txHash,
    fromAmount: formatUnits(BigInt(sending.amount), sending.token.decimals),
    toAmount: formatUnits(BigInt(receiving.amount), receiving.token.decimals),
    fromAmountUsd: sending.amountUSD ?? null,
    toAmountUsd: receiving.amountUSD ?? null,
    status: status === "DONE" && substatus !== "REFUNDED" ? ("done" as const) : ("failed" as const),
    createdAt: sending.timestamp ? new Date(sending.timestamp * 1000) : new Date(),
    completedAt: receiving.timestamp ? new Date(receiving.timestamp * 1000) : null,
  };
  try {
    const [row] = await getDb()
      .insert(bridges)
      .values(verified)
      .onConflictDoUpdate({
        target: bridges.routeId,
        set: {
          ...verified,
          createdAt: sending.timestamp ? verified.createdAt : undefined,
          updatedAt: new Date(),
          sendingTxLink: null,
          receivingTxLink: null,
          fromTokenLogoUri: null,
          toTokenLogoUri: null,
        },
      })
      .returning();
    return Response.json({ success: true, verified: true, persisted: true, bridge: row });
  } catch {
    return Response.json({ success: true, verified: true, persisted: false, bridge: verified });
  }
}
