import { type PropsWithChildren, createElement } from "react";
import { use1inchQuote } from "../use1inchQuote";
import { useDirectSwapQuote } from "../useDirectSwapQuote";
import { usePendleConvert } from "../usePendleConvert";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ one: vi.fn(), kyber: vi.fn(), pendle: vi.fn() }));
vi.mock("../../utils/1inch", () => ({ fetch1inchSwap: mocks.one }));
vi.mock("../../utils/kyber", () => ({ fetchKyberSwap: mocks.kyber }));
vi.mock("../../utils/pendle", () => ({ fetchPendleConvert: mocks.pendle }));
vi.mock("../../utils/forkChain", () => ({ getEffectiveChainId: (n: number) => n }));
vi.mock("../../utils/chainFeatures", () => ({
  is1inchSupported: () => true,
  isKyberSupported: () => true,
  isPendleSupported: () => true,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const src = "0x0000000000000000000000000000000000000001",
  dst = "0x0000000000000000000000000000000000000002";
function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function QuoteProvider({ children }: PropsWithChildren) {
    return createElement(QueryClientProvider, { client }, children);
  };
}
it("drops executable wallet and Pendle quotes immediately while a newly entered amount debounces", async () => {
  mocks.one.mockImplementation(async (_id, p) => ({ dstAmount: p.amount }));
  mocks.pendle.mockImplementation(async (_id, p) => ({ data: { amountTokenOut: p.amountsIn } }));
  const { result, rerender } = renderHook(
    ({ amount }) => {
      const direct = useDirectSwapQuote({ chainId: 1, src, dst, userAddress: src, amount });
      const pendle = usePendleConvert({
        chainId: 1,
        receiver: src,
        tokensIn: src,
        tokensOut: dst,
        amountsIn: amount,
        slippage: 0.01,
      });
      return [direct.data?.dstAmount, pendle.data?.data.amountTokenOut];
    },
    { wrapper: wrapper(), initialProps: { amount: "12" } },
  );
  await waitFor(() => expect(result.current).toEqual(["12", "12"]));
  rerender({ amount: "1" });
  expect(result.current).toEqual([undefined, undefined]);
  expect(mocks.one).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(result.current).toEqual(["1", "1"]), { timeout: 2000 });
});
it("never substitutes another aggregator's calldata for a pinned router", async () => {
  mocks.kyber.mockRejectedValue(new Error("route unavailable"));
  const { result } = renderHook(
    () => use1inchQuote({ chainId: 1, src, dst, from: src, amount: "5", preferredRouter: "kyber" }),
    { wrapper: wrapper() },
  );
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(mocks.one).not.toHaveBeenCalled();
  expect(mocks.pendle).not.toHaveBeenCalled();
});

it("hides cached data after disabling a quote and isolates a late result from a different wallet", async () => {
  let completeOld!: (payload: { dstAmount: string }) => void;
  mocks.one
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          completeOld = resolve;
        }),
    )
    .mockResolvedValueOnce({ dstAmount: "9" });
  const { result, rerender } = renderHook(
    ({ owner, enabled }: { owner: typeof src | typeof dst; enabled: boolean }) =>
      useDirectSwapQuote({ chainId: 1, src, dst, userAddress: owner, amount: "5", enabled }),
    { wrapper: wrapper(), initialProps: { owner: src, enabled: true } },
  );
  await waitFor(() => expect(mocks.one).toHaveBeenCalledTimes(1));
  rerender({ owner: dst, enabled: true });
  await waitFor(() => expect(result.current.data?.dstAmount).toBe("9"));
  completeOld({ dstAmount: "12" });
  rerender({ owner: dst, enabled: false });
  expect(result.current.data).toBeUndefined();
});
