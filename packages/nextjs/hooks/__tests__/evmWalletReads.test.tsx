// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAaveLikeLendingPositions } from "../useAaveLikeLendingPositions";
import { useAlchemixLendingPositions } from "../useAlchemixLendingPositions";
import { useCompoundLendingPositions } from "../useCompoundLendingPositions";
import { useEulerLendingPositions } from "../useEulerLendingPositions";
import { useRiskParams } from "../useRiskParams";
import { useAaveReserveConfigs } from "../usePredictiveLtv";
import { useVenusLendingPositions } from "../useVenusLendingPositions";

type Call = { functionName: string; args?: readonly unknown[]; address?: string };
const mocks = vi.hoisted(() => ({
  wallet: "0x0000000000000000000000000000000000000001",
  single: vi.fn<(call: Call) => unknown>(),
  multi: vi.fn<(call: Call) => unknown>(),
  query: vi.fn(),
  registry: vi.fn(),
  prices: {} as Record<string, number>,
  totals: vi.fn(),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: mocks.wallet }),
  useReadContract: (c: Call) => ({ data: mocks.single(c) }),
  useReadContracts: ({ contracts }: { contracts: Call[] }) => ({
    data: contracts.map(call => {
      const result = mocks.multi(call);
      return result === undefined ? { status: "failure" } : { status: "success", result };
    }),
    isSuccess: true, isFetched: true,
  }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}), useQuery: (opts: unknown) => mocks.query(opts) }));
vi.mock("~~/hooks/scaffold-eth/useDeployedContractInfo", () => ({ useDeployedContractInfo: (c: unknown) => mocks.registry(c) }));
vi.mock("~~/hooks/scaffold-eth", () => ({
  useScaffoldContract: () => ({ data: { address: mocks.wallet, abi: [] } }),
  useScaffoldReadContract: (call: Call) => ({ data: mocks.single(call) }),
}));
vi.mock("~~/hooks/common", () => ({
  useTxCompletedListener: () => undefined, useTxCompletedListenerDelayed: () => undefined,
  useProtocolTotalsFromPositions: (...args: unknown[]) => mocks.totals(...args),
}));
vi.mock("~~/hooks/useTokenPrice", () => ({ useTokenPricesByAddress: () => ({ prices: mocks.prices }) }));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "" }));

const baseA = "0x000000000000000000000000000000000000000a";
const baseB = "0x000000000000000000000000000000000000000b";
const coll = "0x000000000000000000000000000000000000000c";

beforeEach(() => {
  mocks.single.mockReset();
  mocks.multi.mockReset();
  mocks.totals.mockReset();
  mocks.query.mockReset();
  mocks.prices = {};
});

describe("wallet balances and valuations", () => {
  it("uses the requested Spark deployment and chain for reserve configuration, including zero-decimal assets", () => {
    mocks.registry.mockReturnValue({ data: { address: baseA, abi: [] } });
    mocks.single.mockReturnValue([{ token: coll, price: 100000000n, ltv: 7500n, liquidationThreshold: 8500n, decimals: 0 }]);
    const { result } = renderHook(() => useAaveReserveConfigs([coll], 1, true, "SparkGatewayView"));
    expect(mocks.registry).toHaveBeenCalledWith({ contractName: "SparkGatewayView", chainId: 1 });
    expect(mocks.single).toHaveBeenCalledWith(expect.objectContaining({ chainId: 1, address: baseA, args: [[coll]] }));
    expect(result.current.configs[0].decimals).toBe(0);
  });

  it("keeps the account's current leverage separate from its borrowing and liquidation limits", () => {
    mocks.multi.mockImplementation(c => ({ getCurrentLtvBps: 2500n, getMaxLtv: 8000n, getLtv: 7500n } as Record<string, bigint>)[c.functionName]);
    const { result } = renderHook(() => useRiskParams({ gateway: baseA, gatewayAbi: [], marketOrToken: baseB, user: coll, chainId: 1 }));
    expect(result.current).toMatchObject({ ltvBps: 2500n, maxBorrowLtvBps: 7500n, lltvBps: 8000n, hasRiskData: true });
  });

  it("finds collateral in a Compound market with no base balance and preserves its market and decimals", () => {
    mocks.single.mockImplementation(call => call.functionName === "allActiveBaseTokens" ? [baseA, baseB, baseB] : [6, 18]);
    mocks.multi.mockImplementation(call => {
      switch (call.functionName) {
        case "getCompoundData": return [0n, 0n, 0n, 0n, 200000000n, 100000000n];
        case "getPossibleCollaterals": return call.args?.[0] === baseB ? [[coll], [2500000n], ["COL"], [6]] : [[], [], [], []];
        case "getPrices": return [600000000n];
        case "getCollateralFactors": return [[coll], [7500n], [8000n]];
        case "getLiquidationLtvBps": return 8000n;
        case "symbol": return "TOKEN";
        case "decimals": return 6;
      }
    });
    mocks.prices = { [baseB]: 2 };
    const { result } = renderHook(() => useCompoundLendingPositions(1));
    expect(result.current.markets).toHaveLength(2);
    expect(result.current.markets.map(m => m.totalCollateralUsd)).toEqual([0, 15]);
    expect(result.current.markets[1].collaterals[0]).toMatchObject({ balance: 2500000n, decimals: 6, lltvBps: 8000n });
    expect(result.current.totalsComplete).toBe(true);
    expect(mocks.multi.mock.calls.filter(([c]) => c.functionName === "getPrices").map(([c]) => c.args)).toEqual([[baseB, [coll]]]);
  });

  it("keeps a failed Compound collateral read incomplete even when base balances are zero", () => {
    mocks.single.mockImplementation(c => c.functionName === "allActiveBaseTokens" ? [baseA] : [6]);
    mocks.multi.mockImplementation(c => c.functionName === "getCompoundData" ? [0n, 0n, 0n, 0n, 1n, 1n] : undefined);
    const { result } = renderHook(() => useCompoundLendingPositions(1));
    expect(result.current.hasLoadedOnce).toBe(true);
    expect(result.current.totalsComplete).toBe(false);
  });

  it("values Aave raw token decimals, compounds the supply APY and flags unpriced debt", () => {
    const token = { token: baseA, symbol: "USDC", decimals: 6, balance: 2500000n, borrowBalance: 0n,
      price: 100000000n, supplyRate: 10n ** 26n, borrowRate: 2n * 10n ** 26n };
    mocks.single.mockReturnValue([token, { ...token, token: baseB, symbol: "WBTC", decimals: 8, balance: 0n,
      borrowBalance: 40000000n, price: 0n }]);
    const { result } = renderHook(() => useAaveLikeLendingPositions("AaveGatewayView", 1));
    expect(result.current.suppliedPositions[0].balance).toBe(2.5);
    expect(result.current.suppliedPositions[0].currentRate).toBeCloseTo(10.517, 3);
    expect(result.current.borrowedPositions[1]).toMatchObject({ tokenBalance: 40000000n, currentRate: 20 });
    expect(mocks.totals.mock.lastCall?.[4]).toBe(false);
  });

  it("uses Venus exchange rates, model clocks and the underlying-to-vToken mapping, retaining partial debt reads", () => {
    mocks.single.mockImplementation(c => (({
      comptroller: baseB,
      getAllVenusMarkets: [[baseA, baseB], [coll, baseA], ["USDC", "ETH"], [], [6, 18], [10n ** 30n, 2000n * 10n ** 18n]],
      getMarketRates: [[], [10n ** 12n, 10n ** 12n], [10n ** 12n, 10n ** 12n]],
    } as Record<string, unknown>)[c.functionName]));
    mocks.multi.mockImplementation(c => {
      if (c.functionName === "balanceOf") return 100000000n;
      if (c.functionName === "exchangeRateStored") return 2n * 10n ** 16n;
      if (c.functionName === "borrowBalanceStored") return c.address === baseA ? 1000000n : undefined;
      if (c.functionName === "interestRateModel") return c.address;
      if (c.functionName === "blocksPerYear" && c.address === baseA) return 10000n;
    });
    const { result } = renderHook(() => useVenusLendingPositions(42161));
    expect(result.current.comptrollerAddress).toBe(baseB);
    expect(result.current.vTokenByUnderlying.get(coll)).toBe(baseA);
    expect(result.current.suppliedPositions[0]).toMatchObject({ tokenBalance: 2000000n, balance: 2, rateUnavailable: false });
    expect(result.current.borrowedPositions[0]).toMatchObject({ tokenBalance: 1000000n, balance: -1, currentRate: 1 });
    expect(result.current.suppliedPositions[1].rateUnavailable).toBe(true);
    expect(result.current.balancesComplete).toBe(false);
  });

  it("keeps Alchemix CDP debt when the MYT conversion fails and marks the result incomplete", () => {
    mocks.multi.mockImplementation(c => {
      if (c.functionName === "balanceOf") return c.address?.toLowerCase().startsWith("0xf700") ? 1n : 0n;
      if (c.functionName === "tokenOfOwnerByIndex") return 123n;
      if (c.functionName === "getCDP") return [123n, 45n, 1n];
    });
    const { result } = renderHook(() => useAlchemixLendingPositions(42161, mocks.wallet));
    expect(result.current.positions[0]).toMatchObject({ tokenId: 123n, debt: 45n, collateralMyt: 123n, collateralUnderlying: 0n });
    expect(result.current.balancesComplete).toBe(false);
  });

  it("does not display Euler shares as underlying assets on a conversion failure", () => {
    const vault = { address: baseB, symbol: "eUSD", asset: { address: coll, decimals: 6, symbol: "USD" }, borrowApy: 0, supplyApy: 0 };
    const group = { subAccount: mocks.wallet, isMainAccount: true, collaterals: [{ vault }], debt: null };
    mocks.query.mockImplementation(({ queryKey }) => ({
      data: queryKey.includes("positions") ? { positions: [], positionGroups: [group] } : [],
    }));
    mocks.multi.mockImplementation(c => c.functionName === "balanceOf" ? 9n * 10n ** 18n : undefined);
    const { result } = renderHook(() => useEulerLendingPositions(1, mocks.wallet));
    expect(result.current.enrichedPositionGroups[0].collaterals[0].balance).toBe(0n);
    expect(result.current.balancesComplete).toBe(false);
  });
});
