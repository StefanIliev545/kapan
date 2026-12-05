// @vitest-environment node
import { GET as convert } from "../[chainId]/convert/route";
import { GET as markets } from "../[chainId]/markets/route";
import { GET as portfolio } from "../portfolio/[address]/route";
import { afterEach, expect, it, vi } from "vitest";

const tokenA = "0x" + "1".repeat(40);
const tokenB = "0x" + "2".repeat(40);
const router = "0x888888888889758F76e7103c6CbF23ABbF58F946";
const context = { params: Promise.resolve({ chainId: "1" }) };
const request = () =>
  new Request(
    `https://test.local/?receiver=${tokenA}&tokensIn=${tokenA}&tokensOut=${tokenB}&amountsIn=10&slippage=0.01`,
  );
const tx = { to: router, data: "0xa1b2c3d4" };
const input = { token: tokenA, amount: "10" };
const output = { token: tokenB, amount: "9" };
afterEach(() => vi.unstubAllGlobals());

it("returns the route with the configured router and outputs matching the requested asset", async () => {
  const quote = { inputs: [input], routes: [{ tx, outputs: [output] }] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(quote)));
  expect(await (await convert(request(), context)).json()).toEqual(quote);
});

it.each([
  { inputs: [input], routes: [{ tx, outputs: [] }] },
  { inputs: [input], routes: [{ tx: { ...tx, to: tokenA }, outputs: [output] }] },
  { inputs: [input], routes: [{ tx, outputs: [{ ...output, token: tokenA }] }] },
  { inputs: [{ ...input, amount: "11" }], routes: [{ tx, outputs: [output] }] },
  { error: "no routes", providerDetails: "sensitive" },
])("rejects incomplete or mismatched transaction data", async quote => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(quote)));
  expect((await convert(request(), context)).status).toBe(502);
});

it("rejects invalid chain IDs, preserves rate limits and distinguishes a missing portfolio from an empty one", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("private upstream error", { status: 429 }))
    .mockResolvedValueOnce(Response.json({ error: true }))
    .mockResolvedValueOnce(Response.json({ positions: [] }));
  vi.stubGlobal("fetch", fetcher);
  expect((await markets(request(), { params: Promise.resolve({ chainId: "1/other" }) })).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  const limited = await convert(request(), context);
  expect(limited.status).toBe(429);
  expect(await limited.text()).not.toContain("private upstream error");
  const ctx = { params: Promise.resolve({ address: tokenA }) };
  expect((await portfolio(request(), ctx)).status).toBe(502);
  expect(await (await portfolio(request(), ctx)).json()).toEqual({ positions: [] });
});
