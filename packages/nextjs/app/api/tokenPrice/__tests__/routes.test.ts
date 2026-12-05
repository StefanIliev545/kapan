// @vitest-environment node
import { GET as strkPrice } from "../../price/route";
import { GET as tokenPrice } from "../route";
import { afterEach, expect, it, vi } from "vitest";

const request = (query = "") => new Request("https://example.test/?" + query);
const address = "0x" + "1".repeat(40);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("uses exact reported tickers, preserves real zero quotes and omits unavailable tokens", async () => {
  const fetcher = vi.fn(() => Promise.resolve(Response.json({ eth: { usd: 3000 }, zero: { usd: 0 } })));
  vi.stubGlobal("fetch", fetcher);
  expect(await (await tokenPrice(request("symbols=ETH,zero,DepeggedUSD,stEth,eth"))).json()).toEqual({
    prices: { eth: 3000, zero: 0 },
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect((await tokenPrice(request("symbol=DepeggedUSD"))).status).toBe(404);
});

it("keeps currencies separate, identifies stale fallback and expires it", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(0);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ [address]: { usd: 99 } }))
    .mockResolvedValueOnce(Response.json({ [address]: { eur: 88 } }))
    .mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  const query = "chainId=1&addresses=" + address;
  expect(await (await tokenPrice(request(query))).json()).toEqual({ prices: { [address]: 99 } });
  expect(await (await tokenPrice(request(query + "&vs=eur"))).json()).toEqual({ prices: { [address]: 88 } });
  vi.setSystemTime(65_000);
  expect(await (await tokenPrice(request(query))).json()).toMatchObject({
    prices: { [address]: 99 },
    stale: [address],
  });
  vi.setSystemTime(600_001);
  expect((await tokenPrice(request(query))).status).toBe(503);
});

it("rejects malformed addresses before fetching and reports upstream failures for both consumers", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ error: "provider failure" }))
    .mockResolvedValueOnce(Response.json({ starknet: {} }))
    .mockResolvedValueOnce(Response.json({ starknet: { usd: 0.3 } }));
  vi.stubGlobal("fetch", fetcher);
  expect((await tokenPrice(request("chainId=1&addresses=USDC"))).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  expect((await tokenPrice(request("symbol=ETH"))).status).toBe(503);
  expect((await strkPrice(request())).status).toBe(503);
  expect(await (await strkPrice(request())).json()).toEqual({ starknet: { usd: 0.3 } });
});
