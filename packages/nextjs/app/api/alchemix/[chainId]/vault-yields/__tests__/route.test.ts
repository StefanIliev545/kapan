// @vitest-environment node
import { NextRequest } from "next/server";
import { GET } from "../route";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ http: vi.fn(), block: vi.fn() }));
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  http: mocks.http,
  createPublicClient: () => ({ getBlock: mocks.block }),
}));
vi.mock("~~/utils/alchemix/markets", () => ({ getAlchemixMarkets: () => [{ myt: "0x1" }] }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("uses the chain's default RPC without a key and reports unmeasurable yields as unavailable", async () => {
  vi.stubEnv("ALCHEMY_API_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_ALCHEMY_API_KEY", "");
  mocks.block.mockRejectedValue(new Error("unavailable"));
  const response = await GET(new NextRequest("https://example.test/api"), {
    params: Promise.resolve({ chainId: "42161" }),
  });
  expect(mocks.http).toHaveBeenCalledWith(undefined, expect.objectContaining({ timeout: 5000 }));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ yields: {}, error: "Historical vault yields are unavailable" });
});
