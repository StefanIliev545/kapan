import { pendleResponse, validChain } from "../../proxy.server";

export async function GET(request: Request, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId } = await params;
  if (!validChain(chainId)) return Response.json({ error: "Invalid chain ID" }, { status: 400 });
  return pendleResponse(
    request,
    `/core/v1/${chainId}/markets${new URL(request.url).search}`,
    data => Array.isArray(data) || Array.isArray(data.results),
  );
}
