import type { ReactNode } from "react";
import { useInitializeNativeCurrencyPrice } from "../useInitializeNativeCurrencyPrice";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ price: vi.fn(), fetching: vi.fn(), fetchPrice: vi.fn(), token: "eth" }));
vi.mock("../useTargetNetwork", () => ({ useTargetNetwork: () => ({ targetNetwork: { token: calls.token } }) }));
vi.mock("~~/utils/scaffold-eth/fetchPriceFromUniswap", () => ({
  nativeQuoteToken: (network: { token: string }) => network.token,
  fetchPriceFromUniswap: calls.fetchPrice,
}));
vi.mock("~~/services/store/store", () => ({
  useGlobalState: (select: (state: object) => unknown) =>
    select({ setNativeCurrencyPrice: calls.price, setIsNativeCurrencyFetching: calls.fetching }),
}));

it("skips a wallet-free market visit and ignores a late quote from a previous network", async () => {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={query}>{children}</QueryClientProvider>
  );
  let resolveEth!: (value: number) => void;
  calls.fetchPrice
    .mockImplementationOnce(
      () =>
        new Promise<number>(resolve => {
          resolveEth = resolve;
        }),
    )
    .mockResolvedValueOnce(1.25);
  const { rerender, unmount } = renderHook(({ enabled }) => useInitializeNativeCurrencyPrice(enabled), {
    initialProps: { enabled: false },
    wrapper,
  });
  expect(calls.fetchPrice).not.toHaveBeenCalled();
  rerender({ enabled: true });
  await waitFor(() => expect(calls.fetchPrice).toHaveBeenCalledTimes(1));
  calls.token = "matic";
  rerender({ enabled: true });
  await waitFor(() => expect(calls.price).toHaveBeenLastCalledWith(1.25));
  await act(async () => {
    resolveEth(3000);
    await Promise.resolve();
  });
  expect(calls.price).toHaveBeenLastCalledWith(1.25);
  expect(calls.price).not.toHaveBeenCalledWith(3000);
  unmount();
  query.clear();
});
