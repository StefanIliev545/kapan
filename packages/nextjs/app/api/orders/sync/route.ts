import { and, desc, eq, isNotNull } from "drizzle-orm";
import { isAddress, type Hex } from "viem";
import { getDb, orders } from "~~/lib/db";
import { orderNetwork, syncOrderFills } from "~~/lib/orders/syncOrderFills";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.wallet !== "string" || !isAddress(body.wallet)
    || (body.chainId !== undefined && (!Number.isSafeInteger(body.chainId) || !orderNetwork(body.chainId)))) {
    return Response.json({ error: "Supply a wallet address and a supported chain ID." }, { status: 400 });
  }
  try {
    const recent = await getDb().select({ chainId: orders.chainId, hash: orders.orderHash }).from(orders)
      .where(and(eq(orders.userAddress, body.wallet.toLowerCase()), isNotNull(orders.orderHash),
        body.chainId === undefined ? undefined : eq(orders.chainId, body.chainId)))
      .orderBy(desc(orders.createdAt)).limit(50);
    const byChain = new Map<number, Set<Hex>>();
    for (const { chainId, hash } of recent) {
      if (!hash || !/^0x[0-9a-f]{64}$/i.test(hash) || !orderNetwork(chainId)) continue;
      const hashes = byChain.get(chainId) ?? new Set<Hex>();
      hashes.add(hash.toLowerCase() as Hex);
      byChain.set(chainId, hashes);
    }
    let synced = 0;
    for (const [chainId, hashes] of byChain) synced += await syncOrderFills(chainId, { orderHashes: [...hashes] });
    return Response.json({ synced });
  } catch {
    return Response.json({ error: "Order history could not be synchronized. Try again shortly." }, { status: 503 });
  }
}
