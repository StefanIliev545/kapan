import { useNativeCurrencyPrice } from "../useNativeCurrencyPrice";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { priceService } from "~~/services/web3/PriceService";

const { store } = vi.hoisted(() => ({ store: { setNativeCurrencyPrice: vi.fn(), setStrkCurrencyPrice: vi.fn() } }));
vi.mock("~~/services/store/store", () => ({
  useGlobalState: (selector: (state: typeof store) => unknown) => selector(store),
}));
vi.mock("~~/services/web3/PriceService", () => ({ priceService: { startPolling: vi.fn(), stopPolling: vi.fn() } }));

describe("useNativeCurrencyPrice", () => {
  beforeEach(() => vi.clearAllMocks());

  it("delivers price updates to both store fields", () => {
    renderHook(useNativeCurrencyPrice);
    expect(priceService.startPolling).toHaveBeenCalledOnce();
    const [, onPrice] = vi.mocked(priceService.startPolling).mock.calls[0];
    onPrice(1.25);
    expect(store.setNativeCurrencyPrice).toHaveBeenCalledWith(1.25);
    expect(store.setStrkCurrencyPrice).toHaveBeenCalledWith(1.25);
  });

  it("keeps a subscription through rerenders and removes it on unmount", () => {
    const { rerender, unmount } = renderHook(useNativeCurrencyPrice);
    const [subscription] = vi.mocked(priceService.startPolling).mock.calls[0];
    rerender();
    expect(priceService.startPolling).toHaveBeenCalledOnce();
    unmount();
    expect(vi.mocked(priceService.stopPolling).mock.calls[0][0]).toBe(subscription);
  });

  it("unsubscribes multiple consumers independently", () => {
    const first = renderHook(useNativeCurrencyPrice);
    const second = renderHook(useNativeCurrencyPrice);
    const [[firstId], [secondId]] = vi.mocked(priceService.startPolling).mock.calls;
    expect(firstId).not.toBe(secondId);
    first.unmount();
    expect(vi.mocked(priceService.stopPolling).mock.calls[0][0]).toBe(firstId);
    second.unmount();
    expect(vi.mocked(priceService.stopPolling).mock.calls[1][0]).toBe(secondId);
  });
});
