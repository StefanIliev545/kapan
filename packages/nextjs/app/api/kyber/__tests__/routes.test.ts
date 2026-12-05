// @vitest-environment node
import { NextRequest } from "next/server";
import { GET as quote } from "../[chainId]/quote/route";
import { GET as swap } from "../[chainId]/swap/route";
import { afterEach, expect, it, vi } from "vitest";

const tokenIn = `0x${"a".repeat(40)}`;
const tokenOut = `0x${"b".repeat(40)}`;
const routerAddress = `0x${"c".repeat(40)}`;
const sender = `0x${"e".repeat(40)}`;
const routeSummary = { amountIn: "10", amountOut: "20", tokenIn, tokenOut, gas: "14", route: [] };
const context = { params: Promise.resolve({ chainId: "1" }) };
const request = (extra = "") =>
  new NextRequest(
    `https://test.local/?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=10&to=${tokenOut}&sender=${sender}${extra}`,
  );
const env = (data: unknown) => Response.json({ code: 0, data });
afterEach(() => vi.unstubAllGlobals());
it("uses the built transaction's amounts, address and data and passes both parties separately", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(env({ routerAddress, routeSummary }))
    .mockResolvedValueOnce(env({ routerAddress, amountIn: "10", amountOut: "19", data: "0xaabbccdd" }));
  vi.stubGlobal("fetch", fetcher);
  const response = await swap(request("&slippageTolerance=29.000000000000004"), context);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ amountOut: "19", gas: "14", data: "0xaabbccdd", routerAddress });
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({
    sender,
    recipient: tokenOut,
    slippageTolerance: 29,
    routeSummary,
  });
});
it("rejects malformed or mismatched routes and does not request calldata", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(env({ routerAddress, routeSummary: { ...routeSummary, tokenOut: tokenIn } }));
  vi.stubGlobal("fetch", fetcher);
  expect((await swap(request(), context)).status).toBe(502);
  expect(fetcher).toHaveBeenCalledOnce();
});
it("retains HTTP rate limiting, including non-JSON upstream responses", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("rate limit", { status: 429 })));
  expect((await quote(request(), context)).status).toBe(429);
});
it("rejects bad input before contacting a provider", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  expect((await swap(request("&slippageTolerance=hello"), context)).status).toBe(400);
  expect((await quote(new NextRequest("https://x.test/?amountIn=banana"), context)).status).toBe(400);
  expect((await quote(request(), { params: Promise.resolve({ chainId: "1extra" }) })).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
