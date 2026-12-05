// @vitest-environment node
import { NextRequest } from "next/server";
import { GET } from "../[chainId]/positions-onchain/route";
import { afterEach, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ readContract: vi.fn() }));
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => reads,
}));
vi.mock("~~/contracts/deployedContracts", () => ({
  default: { 8453: { MorphoBlueGatewayView: { address: "0x0", abi: [] } } },
}));
vi.mock("~~/utils/constants", () => ({ MORPHO_GRAPHQL_API: "https://upstream.test/graphql" }));
const marketId = "0x" + "0".repeat(63) + "1";
const user = "0x" + "a".repeat(40);
const market = { marketId, loanAsset: { address: user }, irmAddress: user, lltv: "1" };
const large = "987654321098765432101";
const position = { market, state: { collateral: large, supplyAssets: large, borrowAssets: "0" } };
function mockGraph() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      const key = JSON.parse(init.body).query.includes("marketPositions(") ? "marketPositions" : "markets";
      return Response.json({ data: { [key]: { items: key === "markets" ? [market] : [position] } } });
    }),
  );
}
const retrieve = async () =>
  (
    await (
      await GET(new NextRequest("https://test.local/?user=" + user), { params: Promise.resolve({ chainId: "8453" }) })
    ).json()
  ).userByAddress.marketPositions;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("preserves exact balances beyond JavaScript number precision for both indexed and gateway positions", async () => {
  mockGraph();
  reads.readContract
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      { marketId, collateralBalance: BigInt(large), supplyBalance: BigInt(large), borrowBalance: 0n },
    ]);
  for (let i = 0; i < 2; i++) {
    expect((await retrieve())[0]).toMatchObject({ collateralRaw: large, supplyAssetsRaw: large, borrowAssetsRaw: "0" });
  }
});
it("honors an observed onchain zero over a lagging indexed position", async () => {
  mockGraph();
  reads.readContract.mockResolvedValueOnce([{ marketId, collateralBalance: 0n, borrowBalance: 0n, supplyBalance: 0n }]);
  expect(await retrieve()).toEqual([]);
});
