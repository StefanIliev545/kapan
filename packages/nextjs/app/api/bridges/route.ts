import type { NextRequest } from "next/server";
import { syncBridge, verifiedBridgeId } from "./history.server";
import { desc, eq } from "drizzle-orm";
import { bridges, getDb } from "~~/lib/db";
import { bridgeIdentity, bridgeKey, bridgeWallet } from "~~/utils/bridgeIdentity";

export async function GET(req: NextRequest) {
  const wallet = bridgeWallet.safeParse(req.nextUrl.searchParams.get("wallet"));
  if (!wallet.success) return Response.json({ error: "Invalid wallet parameter" }, { status: 400 });
  try {
    const rows = await getDb()
      .select()
      .from(bridges)
      .where(eq(bridges.userAddress, wallet.data))
      .orderBy(desc(bridges.createdAt))
      .limit(50);
    const verified = [];
    const candidates = [];
    for (const row of rows) {
      const identity = bridgeIdentity.safeParse(row);
      if (!identity.success) continue;
      if (row.routeId === bridgeKey(identity.data) && row.id === verifiedBridgeId(row.routeId)) verified.push(row);
      else candidates.push(identity.data);
    }
    return Response.json({ bridges: verified, candidates }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Failed to fetch bridge history" }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const body: unknown = await req.json().catch(() => null);
  const identity = bridgeIdentity.safeParse(body);
  if (!identity.success) {
    // Older widgets announce a route before a sending transaction exists. It stays local until verifiable.
    const pending = bridgeIdentity.omit({ sendingTxHash: true }).safeParse(body);
    if (pending.success && typeof body === "object" && body && !("sendingTxHash" in body)) {
      return Response.json({ verified: false }, { status: 202 });
    }
    return Response.json({ error: "Invalid bridge transaction identity" }, { status: 400 });
  }
  return syncBridge(identity.data, req.signal);
}
