import { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

const SUPPORTED_CHAINS = new Set(["1", "10", "8453", "42161", "59144"]);

export async function GET(_request: Request, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId } = await params;
  if (!SUPPORTED_CHAINS.has(chainId)) {
    return Response.json({ error: "Unsupported network" }, { status: 404 });
  }

  const snapshot = await getChainRateSnapshot(Number(chainId));
  const unavailable = !snapshot.complete && snapshot.rows.length === 0;
  return Response.json(snapshot, {
    status: unavailable ? 503 : 200,
    headers: {
      "Cache-Control": snapshot.complete ? "public, s-maxage=60, stale-while-revalidate=120" : "no-store",
    },
  });
}
