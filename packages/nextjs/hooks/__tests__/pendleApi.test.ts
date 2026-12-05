// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "~~/app/api/pendle/[chainId]/markets/route";

function requestMarkets(chainId: string, search = "") {
  const request = new NextRequest(`http://localhost/api/pendle/${chainId}/markets${search}`);
  return GET(request, { params: Promise.resolve({ chainId }) });
}

afterEach(() => vi.unstubAllGlobals());

describe("Pendle markets route", () => {
  const markets = [{ pt: { symbol: "PT-USDC" } }];

  it.each([{ results: markets, total: 1 }, markets])("returns a supported market payload unchanged", async data => {
    const fetch = vi.fn().mockResolvedValue(Response.json(data));
    vi.stubGlobal("fetch", fetch);

    const response = await requestMarkets("42161", "?order_by=name%3A1&skip=100&limit=1");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(data);
    expect(String(fetch.mock.calls[0][0])).toBe(
      "https://api-v2.pendle.finance/core/v1/42161/markets?order_by=name%3A1&skip=100&limit=1",
    );
  });

  it("preserves rate-limit errors from the provider", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Too many requests" }, { status: 429 })));
    const response = await requestMarkets("1");
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: "Too many requests", statusCode: 429 });
  });

  it.each([Response.json({ error: "Unavailable" }), new Response("Not JSON"), Response.json(null)])(
    "reports unusable successful upstream responses as gateway failures",
    async upstream => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(upstream));
      const response = await requestMarkets("1");
      expect(response.status).toBe(502);
      expect(await response.json()).toHaveProperty("error");
    },
  );

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await requestMarkets("1")).status).toBe(502);
  });

  it("rejects a malformed chain before fetching", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await requestMarkets("unknown")).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// RUN_PENDLE_LIVE=1 yarn workspace @se-2/nextjs test hooks/__tests__/pendleApi.test.ts
describe.runIf(process.env.RUN_PENDLE_LIVE === "1")("Pendle upstream smoke", () => {
  it.each(["1", "42161", "10", "8453"])(
    "serves markets on chain %s",
    async chainId => {
      const response = await requestMarkets(chainId, "?skip=0&limit=1");
      expect(response.status).toBe(200);
      const data = await response.json();
      expect((data.results ?? data).length).toBeGreaterThan(0);
    },
    20_000,
  );
});
