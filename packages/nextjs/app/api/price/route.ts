export async function GET(request: Request) {
  try {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=starknet&vs_currencies=usd", {
      next: { revalidate: 60 },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
    });
    if (response.ok) {
      const price = (await response.json())?.starknet?.usd;
      if (typeof price === "number" && Number.isFinite(price) && price >= 0) {
        return Response.json({ starknet: { usd: price } });
      }
    }
  } catch {
    // Report unavailability so the existing price service can retry and keep its last observation.
  }
  return Response.json({ error: "STRK price unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
