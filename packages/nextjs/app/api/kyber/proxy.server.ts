import type { NextRequest } from "next/server";
import { z } from "zod";
import { getKyberChainName } from "~~/utils/kyber";

const address = z.string().regex(/^0x[0-9a-f]{40}$/i);
const amount = z.string().refine(value => /^[1-9]\d{0,77}$/.test(value) && BigInt(value) < 1n << 256n);
const quoteData = z.object({
  routerAddress: address,
  routeSummary: z.object({ tokenIn: address, tokenOut: address, amountIn: amount, amountOut: amount }).passthrough(),
});
const buildData = z.object({
  routerAddress: address,
  amountIn: amount,
  amountOut: amount,
  data: z.string().regex(/^0x(?:[\da-f]{2}){4,}$/i),
  amountInUsd: z.string().optional(),
  amountOutUsd: z.string().optional(),
  gas: z.string().optional(),
  gasUsd: z.string().optional(),
  outputChange: z.unknown().optional(),
});
const fail = (error: string, status: number) => Response.json({ error }, { status });

async function upstream(url: string, signal: AbortSignal, body?: object): Promise<{ data: unknown } | Response> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!response.ok) return fail("Kyber request failed", response.status);
  const envelope = await response.json();
  if (typeof envelope?.code !== "number") return fail("Invalid Kyber response", 502);
  return envelope.code === 0 ? { data: envelope.data } : fail("Kyber could not route this swap", 422);
}

function validBuildParams(
  recipient: string | null,
  sender: string | null,
  tolerance: string,
  bps: number,
  deadline: string | null,
) {
  return (
    address.safeParse(recipient).success &&
    address.safeParse(sender).success &&
    /^\d+(?:\.\d+)?$/.test(tolerance) &&
    Math.abs(Number(tolerance) - bps) <= 1e-7 &&
    bps <= 10000 &&
    (deadline === null || (/^[1-9]\d*$/.test(deadline) && Number.isSafeInteger(Number(deadline))))
  );
}

function routeQuery(query: URLSearchParams, tokenIn: string, tokenOut: string, amountIn: string) {
  const routeParams = new URLSearchParams({
    tokenIn: tokenIn,
    tokenOut: tokenOut,
    amountIn: amountIn,
  });
  for (const key of ["saveGas", "includedSources", "excludedSources"]) {
    const value = query.get(key);
    if (value) routeParams.set(key, value);
  }
  return routeParams;
}

export const kyberProxy =
  (operation: "quote" | "swap") =>
  async (request: NextRequest, { params }: { params: Promise<{ chainId: string }> }) => {
    const { chainId } = await params;
    const chain = /^[1-9]\d*$/.test(chainId) && getKyberChainName(Number(chainId));
    if (!chain) return fail("Unsupported chain", 400);
    const query = request.nextUrl.searchParams;
    const tokenIn = address.safeParse(query.get("tokenIn"));
    const tokenOut = address.safeParse(query.get("tokenOut"));
    const amountIn = amount.safeParse(query.get("amountIn"));
    if (!tokenIn.success || !tokenOut.success || !amountIn.success) return fail("Invalid tokens or input amount", 400);
    const recipient = query.get("to") ?? query.get("recipient");
    const sender = query.get("sender") ?? recipient;
    const tolerance = query.get("slippageTolerance") ?? "50";
    const bps = Math.round(Number(tolerance));
    const deadline = query.get("deadline");
    if (operation === "swap" && !validBuildParams(recipient, sender, tolerance, bps, deadline)) {
      return fail("Invalid recipient, sender, slippage tolerance or deadline", 400);
    }
    const routeParams = routeQuery(query, tokenIn.data, tokenOut.data, amountIn.data);
    const base = `https://aggregator-api.kyberswap.com/${chain}/api/v1`;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12000)]);
    try {
      const route = await upstream(`${base}/routes?${routeParams}`, signal);
      if (route instanceof Response) return route;
      const parsed = quoteData.safeParse(route.data);
      if (!parsed.success) return fail("Invalid Kyber route", 502);
      const { routeSummary, routerAddress } = parsed.data;
      if (
        routeSummary.tokenIn.toLowerCase() !== tokenIn.data.toLowerCase() ||
        routeSummary.tokenOut.toLowerCase() !== tokenOut.data.toLowerCase() ||
        routeSummary.amountIn !== amountIn.data
      ) {
        return fail("Kyber route does not match the requested swap", 502);
      }
      if (operation === "quote") return Response.json(parsed.data);
      const result = await upstream(`${base}/route/build`, signal, {
        routeSummary,
        sender,
        recipient,
        slippageTolerance: bps,
        deadline: deadline ? Number(deadline) : undefined,
        enableGasEstimation: false,
      });
      if (result instanceof Response) return result;
      const build = buildData.safeParse(result.data);
      if (
        !build.success ||
        build.data.routerAddress.toLowerCase() !== routerAddress.toLowerCase() ||
        build.data.amountIn !== amountIn.data
      )
        return fail("Invalid Kyber transaction response", 502);
      return Response.json({
        ...build.data,
        gas: build.data.gas ?? routeSummary.gas,
        gasUsd: build.data.gasUsd ?? routeSummary.gasUsd,
        amountInUsd: build.data.amountInUsd ?? routeSummary.amountInUsd,
        amountOutUsd: build.data.amountOutUsd ?? routeSummary.amountOutUsd,
      });
    } catch {
      return fail("Kyber response unavailable", 502);
    }
  };
