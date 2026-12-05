import type { NextRequest } from "next/server";
import { syncBridge } from "../history.server";
import { eq } from "drizzle-orm";
import { bridges, getDb } from "~~/lib/db";
import { bridgeIdentity, bridgeTxHash } from "~~/utils/bridgeIdentity";

/** Legacy update requests can trigger verification. LI.FI supplies the transfer result. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ routeId: string }> }) {
  const { routeId } = await params;
  if (!/^[\w:-]{1,160}$/.test(routeId)) return Response.json({ error: "Invalid route ID" }, { status: 400 });
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body))
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const candidate = "sendingTxHash" in body ? bridgeTxHash.safeParse(body.sendingTxHash) : undefined;
  if (candidate && !candidate.success) return Response.json({ error: "Invalid transaction hash" }, { status: 400 });
  try {
    const [row] = await getDb().select().from(bridges).where(eq(bridges.routeId, routeId)).limit(1);
    if (!row) return Response.json({ error: "Bridge not found" }, { status: 404 });
    if (row.sendingTxHash && candidate && candidate.data !== row.sendingTxHash.toLowerCase())
      return Response.json({ error: "Transaction mismatch" }, { status: 409 });
    const identity = bridgeIdentity.safeParse({ ...row, sendingTxHash: row.sendingTxHash || candidate?.data });
    if (!identity.success) return Response.json({ verified: false }, { status: 202 });
    return syncBridge(identity.data, req.signal);
  } catch {
    return Response.json({ error: "Bridge history is unavailable" }, { status: 503 });
  }
}
