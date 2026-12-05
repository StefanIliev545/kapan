// @vitest-environment node
import { getChainRateSnapshot } from "../protocolRates.server";
import { beforeEach, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ getBlockNumber: vi.fn(), readContract: vi.fn(), multicall: vi.fn() }));
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => client,
}));
vi.mock("react", async importOriginal => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: (read: unknown) => read,
}));
vi.mock("next/cache", () => ({ unstable_cache: (read: unknown) => read }));
vi.mock("~~/contracts/hardhat/deployedContracts", () => ({
  default: {
    1: {
      AaveGatewayView: { address: "aave", abi: [] },
      CompoundGatewayView: { address: "compound", abi: [] },
      VenusGatewayView: { address: "venus", abi: [] },
    },
  },
}));

const ok = (result: unknown) => ({ status: "success", result });
const failed = { status: "failure" };

beforeEach(() => {
  vi.resetAllMocks();
  client.getBlockNumber.mockResolvedValue(17n);
  client.readContract.mockImplementation(async ({ functionName, blockNumber }) => {
    expect(blockNumber).toBe(17n);
    switch (functionName) {
      case "getAllTokensInfo":
        return [{ token: "A", symbol: "USDC", supplyRate: 2n * 10n ** 25n, borrowRate: 4n * 10n ** 25n }];
      case "getAllVenusMarkets":
        return [
          ["vA", "vB"],
          ["B", "C"],
          ["USDC", "ETH"],
        ];
      case "getMarketRates":
        return [[], [10n ** 9n, 10n ** 9n], [2n * 10n ** 9n, 2n * 10n ** 9n]];
      case "allActiveBaseTokens":
        return ["D"];
      default:
        throw new Error("Unexpected call");
    }
  });
  client.multicall.mockImplementation(async ({ contracts, blockNumber }) => {
    expect(blockNumber).toBe(17n);
    switch (contracts[0].functionName) {
      case "symbol":
        return [ok("UNIQUE")];
      case "getCompoundData":
        return [ok([10n ** 9n, 2n * 10n ** 9n])];
      case "interestRateModel":
        return [ok("secondsModel"), ok("blocksModel")];
      case "blocksOrSecondsPerYear":
        return [ok(31536000n), failed, failed, ok(2102400n)];
      default:
        throw new Error("Unexpected call");
    }
  });
});

it("uses one block and comparable nominal APR across ray, per-second, and per-slot markets", async () => {
  const snapshot = await getChainRateSnapshot(1);
  expect(snapshot.complete).toBe(true);
  expect(snapshot.rows).toEqual([
    { protocol: "aave", symbol: "USDC", tokenAddress: "a", supplyApr: 2, borrowApr: 4 },
    { protocol: "compound", symbol: "UNIQUE", tokenAddress: "d", supplyApr: 3.1536, borrowApr: 6.3072 },
    { protocol: "venus", symbol: "USDC", tokenAddress: "b", supplyApr: 3.1536, borrowApr: 6.3072 },
    { protocol: "venus", symbol: "ETH", tokenAddress: "c", supplyApr: 0.21024, borrowApr: 0.42048 },
  ]);
});

it("keeps successfully read markets and marks an unresolved Venus clock as partial", async () => {
  const read = client.multicall.getMockImplementation();
  if (!read) throw new Error("Missing multicall fixture");
  client.multicall.mockImplementation(args =>
    args.contracts[0].functionName === "blocksOrSecondsPerYear" ? [ok(31536000n), failed, failed, failed] : read(args),
  );
  const snapshot = await getChainRateSnapshot(1);
  expect(snapshot.complete).toBe(false);
  expect(snapshot.rows).toHaveLength(3);
  expect(snapshot.rows.some(row => row.tokenAddress === "c")).toBe(false);
});

it("keeps other protocol rows when one gateway fails", async () => {
  const read = client.readContract.getMockImplementation();
  if (!read) throw new Error("Missing contract fixture");
  client.readContract.mockImplementation(args => {
    if (args.functionName === "getAllTokensInfo") throw new Error("Gateway unavailable");
    return read(args);
  });
  const snapshot = await getChainRateSnapshot(1);
  expect(snapshot.complete).toBe(false);
  expect(snapshot.rows.map(row => row.protocol)).toEqual(["compound", "venus", "venus"]);
});

it("distinguishes upstream failure from a successfully read empty chain", async () => {
  client.getBlockNumber.mockRejectedValueOnce(new Error("RPC unavailable"));
  await expect(getChainRateSnapshot(1)).resolves.toMatchObject({ rows: [], complete: false });
  client.readContract.mockImplementation(({ functionName }) =>
    functionName === "getAllVenusMarkets" ? [[], [], []] : [],
  );
  await expect(getChainRateSnapshot(1)).resolves.toMatchObject({ rows: [], complete: true });
});
