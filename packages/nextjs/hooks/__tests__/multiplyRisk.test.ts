import { type PropsWithChildren, createElement } from "react";
import { type ReserveConfig, useMultiplyReserveLimits } from "../usePredictiveLtv";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { type Address } from "viem";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { adjustMaxLeverageForSlippage, computeSubmitFlags } from "~~/components/modals/multiplyEvmHelpers";

const a = "0x0000000000000000000000000000000000000001",
  b = "0x0000000000000000000000000000000000000002";
const mock = vi.hoisted(() => ({ configs: [] as ReserveConfig[], read: vi.fn() }));
vi.mock("../scaffold-eth/useDeployedContractInfo", () => ({
  useDeployedContractInfo: () => ({ data: { address: a, abi: [] } }),
}));
vi.mock("~~/utils/constants/contracts", () => ({ getContractAddress: () => a }));
vi.mock("wagmi", () => ({
  usePublicClient: () => ({ readContract: mock.read }),
  useReadContract: ({ query }: { query: { enabled: boolean } }) => ({ data: query.enabled ? mock.configs : undefined }),
}));
const reserve: ReserveConfig = {
  token: a,
  ltv: 2500n,
  liquidationThreshold: 4000n,
  price: 120000000n,
  decimals: 18,
  usageAsCollateralEnabled: true,
  borrowingEnabled: true,
};
const category = {
  id: 2,
  ltv: 9000,
  liquidationThreshold: 9500,
  liquidationBonus: 100,
  label: "Category",
  collateralBitmap: 1n << 5n,
  borrowableBitmap: 1n << 9n,
};
const normal = {
  swapRouter: "1inch",
  oneInchQuote: {},
  pendleQuote: undefined,
  kyberAdapter: undefined,
  oneInchAdapter: {},
  pendleAdapter: undefined,
  collateral: {},
  debt: {},
  marginAmountRaw: 2n,
  walletBalance: 2n,
  validMarket: true,
  leverage: 1.2,
  maxLeverage: 1.3,
  isSwapQuoteLoading: false,
  conditionalOrderReady: true,
  conditionalOrderTriggerParams: {},
};
beforeEach(() => {
  mock.configs = [reserve, { ...reserve, token: b }];
  mock.read.mockImplementation(async ({ functionName }: { functionName: string }) =>
    functionName === "getPool" ? a : 0n,
  );
});
afterEach(() => {
  cleanup();
  mock.read.mockReset();
});
function mount(accountMode = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Provider({ children }: PropsWithChildren) {
    return createElement(QueryClientProvider, { client }, children);
  }
  return renderHook(
    ({ collateral, chainId }: { collateral: Address; chainId: number }) =>
      useMultiplyReserveLimits("Aave", collateral, b, chainId, a, true, accountMode ? category : null),
    { wrapper: Provider, initialProps: { collateral: a as Address, chainId: 1 } },
  );
}
it("uses the chosen reserve's actual 25% borrowing cap for a fresh wallet and invalidates on token or network change", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.limits).toEqual({ borrowBps: 2500n, liquidationBps: 4000n }));
  view.rerender({ collateral: "0x0000000000000000000000000000000000000003", chainId: 1 });
  expect(view.result.current.limits).toBeUndefined();
  mock.configs = [
    { ...reserve, ltv: 0n },
    { ...reserve, token: b },
  ];
  view.rerender({ collateral: a, chainId: 10 });
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  expect(view.result.current.limits).toBeUndefined();
});
it("only applies E-Mode to listed reserve IDs eligible under the connected wallet's active category", async () => {
  mock.read.mockImplementation(async ({ functionName, args }) => {
    if (functionName === "getPool") return a;
    if (functionName === "getUserEMode") return 2;
    return [0n, 0n, 0n, 0n, 0n, 0n, args[0] === a ? 5 : 9];
  });
  const view = mount(true);
  await waitFor(() => expect(view.result.current.limits?.borrowBps).toBe(9000n));
  mock.read.mockImplementation(async ({ functionName, args }) => {
    if (functionName === "getPool") return a;
    if (functionName === "getUserEMode") return 2;
    return [0n, 0n, 0n, 0n, 0n, 0n, args[0] === a ? 5 : 8];
  });
  view.rerender({ collateral: a, chainId: 10 });
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  expect(view.result.current.limits).toBeUndefined();
});
it.each(["market", "limit"] as const)(
  "blocks %s submits for missing or superseded risk and excessive margin",
  executionType => {
    expect(computeSubmitFlags({ ...normal, executionType }).canSubmit).toBe(true);
    for (const override of [{ validMarket: false }, { maxLeverage: 1.1 }, { walletBalance: 1n }]) {
      expect(computeSubmitFlags({ ...normal, executionType, ...override }).canSubmit).toBe(false);
    }
    expect(adjustMaxLeverageForSlippage(1.006, 0)).toBeLessThanOrEqual(1.006);
  },
);
