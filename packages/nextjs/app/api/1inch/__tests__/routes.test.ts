// @vitest-environment node
import { NextRequest } from "next/server";
import { GET as quote } from "../[chainId]/quote/route";
import { GET as swap } from "../[chainId]/swap/route";
import { GET as tokens } from "../[chainId]/tokens/route";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const context = (chainId = "8453") => ({ params: Promise.resolve({ chainId }) });
const request = () => new NextRequest("https://example.test/api/1inch/8453/quote?src=input&dst=output&amount=1");
const upstream = vi.fn<typeof fetch>();

describe("1inch routes", () => {
  beforeEach(() => {
    vi.stubEnv("ONE_INCH_API_KEY", "server-fixture");
    vi.stubEnv("NEXT_PUBLIC_ONE_INCH_API_KEY", "legacy-fixture");
    vi.stubEnv("NEXT_ONE_INCH_API_KEY", "");
    upstream.mockReset();
    vi.stubGlobal("fetch", upstream);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ["quote", quote],
    ["swap", swap],
  ] as const)("forwards %s with private, bounded fetch and preserves its data", async (name, handler) => {
    upstream.mockResolvedValue(Response.json({ dstAmount: "42" }));
    const response = await handler(request(), context());
    const [[url, options]] = upstream.mock.calls;
    expect(String(url)).toBe(`https://api.1inch.dev/swap/v6.0/8453/${name}?src=input&dst=output&amount=1`);
    expect(options).toMatchObject({
      cache: "no-store",
      headers: { Authorization: "Bearer server-fixture" },
      signal: expect.any(AbortSignal),
    });
    expect(await response.json()).toEqual({ dstAmount: "42" });
  });

  it("keeps token metadata cacheable, drops unrelated query strings and supports legacy credentials", async () => {
    vi.stubEnv("ONE_INCH_API_KEY", "");
    upstream.mockResolvedValue(Response.json({ tokens: {} }));
    const response = await tokens(request(), context());
    const [[url, options]] = upstream.mock.calls;
    expect(String(url)).toBe("https://api.1inch.dev/swap/v6.0/8453/tokens");
    expect(options).toMatchObject({ next: { revalidate: 300 }, headers: { Authorization: "Bearer legacy-fixture" } });
    expect(await response.json()).toEqual({ tokens: {} });
  });

  it("preserves upstream swap status and useful API descriptions", async () => {
    upstream.mockResolvedValue(
      Response.json({ error: "Bad Request", message: "Insufficient liquidity" }, { status: 400 }),
    );
    const response = await swap(request(), context());
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Bad Request",
      description: "Insufficient liquidity",
      statusCode: 400,
    });
  });

  it.each([new Response("<html>upstream details</html>"), new Response("x".repeat(8 * 1024 * 1024 + 1))])(
    "withholds unreadable upstream content",
    async upstreamResponse => {
      upstream.mockResolvedValue(upstreamResponse);
      const response = await quote(request(), context());
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "1inch API returned invalid response" });
    },
  );

  it.each(["8453x", "0", "9007199254740992"])(
    "rejects invalid chain %s before making an upstream request",
    async chain => {
      expect((await quote(request(), context(chain))).status).toBe(400);
      expect(upstream).not.toHaveBeenCalled();
    },
  );
});
