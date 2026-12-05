import type { NextRequest } from "next/server";
import { z } from "zod";
import { COW_API_URLS } from "~~/utils/constants";

export const address = z.string().regex(/^0x[0-9a-f]{40}$/i);
export const amount = z.string().refine(value => /^\d{1,78}$/.test(value) && BigInt(value) < 1n << 256n);
export const hash = z.string().regex(/^0x[0-9a-f]{64}$/i);
export const uid = z.string().regex(/^0x[0-9a-f]{112}$/i);
export const failure = (error: string, status = 400) => Response.json({ error }, { status });
export type Params = { params: Promise<{ chainId: string }> };
export function orderbook(chain: string) {
  return /^[1-9]\d*$/.test(chain) ? COW_API_URLS[Number(chain)] : undefined;
}

export async function forward(
  url: string,
  request: NextRequest,
  validate: (data: unknown) => unknown | undefined,
  body?: unknown,
  method = request.method,
) {
  try {
    const response = await fetch(url, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
    });
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const details = z
        .object({ errorType: z.string().optional(), description: z.string().optional() })
        .safeParse(data);
      return Response.json(
        details.success && (details.data.errorType || details.data.description)
          ? details.data
          : { error: "CoW orderbook request failed" },
        { status: response.status },
      );
    }
    const result = validate(data);
    return result === undefined
      ? failure("Invalid CoW orderbook response", 502)
      : Response.json(result, { status: response.status });
  } catch {
    return failure("CoW orderbook unavailable", 502);
  }
}
