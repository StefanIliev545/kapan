// @vitest-environment node
import { NextRequest } from "next/server";
import { GET } from "../[chainId]/positions/route";
import { afterEach, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ multicall: vi.fn() }));
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => reads,
}));
const asset = "0x" + "1".repeat(40);
const vault = "0x" + "2".repeat(40);
const ok = (result: unknown) => ({ status: "success", result });
const empty = () => Array.from({ length: 256 }, () => ok([]));
const wallet = () =>
  GET(new NextRequest("https://test.local/?user=" + asset), { params: Promise.resolve({ chainId: "42161" }) });
afterEach(() => {
  reads.multicall.mockReset();
  vi.unstubAllGlobals();
});
it("distinguishes confirmed empty Euler profiles from incomplete EVC discovery", async () => {
  reads.multicall.mockResolvedValueOnce(empty()).mockResolvedValueOnce(empty());
  expect(await (await wallet()).json()).toEqual({ positions: [], positionGroups: [] });
  reads.multicall.mockResolvedValueOnce([...empty().slice(1), { status: "failure" }]).mockResolvedValueOnce(empty());
  expect((await wallet()).status).toBe(502);
});
it("requires real underlying decimals and marks unavailable APYs without hiding positions", async () => {
  const withDeposit = [ok([vault]), ...empty().slice(1)];
  const discovery = () =>
    reads.multicall
      .mockResolvedValueOnce(withDeposit)
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce([ok(asset), ok("eUSDC"), ok("vault")]);
  discovery().mockResolvedValueOnce([ok("USDC"), { status: "failure" }]);
  expect((await wallet()).status).toBe(502);
  discovery().mockResolvedValueOnce([ok("USDC"), ok(6)]);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const data = await (await wallet()).json();
  expect(data.positions[0].vault).toMatchObject({ asset: { decimals: 6 }, unreportedRates: ["supply", "borrow"] });
});
