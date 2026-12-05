import { addressPattern, pendleResponse } from "../../proxy.server";

export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!addressPattern.test(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  return pendleResponse(request, `/core/v1/dashboard/positions/database/${address}?filterUsd=0.1`, data =>
    [data.positions, data.openPositions, data.chains].some(Array.isArray),
  );
}
