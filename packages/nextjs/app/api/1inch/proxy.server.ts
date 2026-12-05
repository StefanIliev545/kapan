import type { NextRequest } from "next/server";
import { Buffer } from "node:buffer";

type Operation = "quote" | "swap" | "tokens";
type Params = { params: Promise<{ chainId: string }> };
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

async function readJson(response: Response) {
  if (!response.body) throw new Error("Empty response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("Response too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** A server route handler with a fixed upstream endpoint and per-request credentials. */
export const oneInchProxy =
  (operation: Operation) =>
  async (request: NextRequest, { params }: Params) => {
    const { chainId } = await params;
    if (!/^[1-9]\d*$/.test(chainId) || !Number.isSafeInteger(Number(chainId))) {
      return Response.json({ error: "Invalid chain ID" }, { status: 400 });
    }
    const key =
      process.env.ONE_INCH_API_KEY || process.env.NEXT_PUBLIC_ONE_INCH_API_KEY || process.env.NEXT_ONE_INCH_API_KEY;
    if (!key) return Response.json({ error: "API Key missing in server environment" }, { status: 500 });

    const url = new URL(`https://api.1inch.dev/swap/v6.0/${chainId}/${operation}`);
    if (operation !== "tokens") url.search = request.nextUrl.search;
    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        ...(operation === "tokens" ? { next: { revalidate: 300 } } : { cache: "no-store" }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
        redirect: "error",
      });
      let data;
      try {
        data = await readJson(response);
      } catch {
        return Response.json({ error: "1inch API returned invalid response" }, { status: 500 });
      }
      if (!response.ok && operation === "swap") {
        return Response.json(
          {
            error: data?.error || "1inch API error",
            description: data?.description || data?.message || "Swap request failed",
            statusCode: data?.statusCode || response.status,
          },
          { status: response.status },
        );
      }
      return Response.json(data, { status: response.status });
    } catch {
      return Response.json({ error: "Failed to fetch from 1inch API" }, { status: 500 });
    }
  };
