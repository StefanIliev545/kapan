const ORIGIN = "https://api-v2.pendle.finance";
export const addressPattern = /^0x[0-9a-f]{40}$/i;
export const validChain = (id: string) => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));

export async function pendleResponse(request: Request, path: string, accepts: (data: any) => boolean) {
  try {
    const response = await fetch(new URL(path, ORIGIN), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) {
      const status = response.status >= 400 && response.status <= 599 ? response.status : 502;
      return Response.json(
        { error: status === 429 ? "Too many requests" : "Pendle request failed", statusCode: status },
        { status },
      );
    }
    const data = await response.json();
    if (data && !data.error && accepts(data)) return Response.json(data);
  } catch {
    // Includes timeout, invalid JSON and network failures.
  }
  return Response.json({ error: "Pendle returned an unavailable or invalid response" }, { status: 502 });
}
