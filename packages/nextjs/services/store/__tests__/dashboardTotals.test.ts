import { createDashboardTotalsStore } from "../dashboardTotals";
import { expect, it, vi } from "vitest";

it("replaces a protocol contribution without double counting loaded sources", () => {
  const store = createDashboardTotalsStore(true);
  const publish = store.getState().setProtocolTotals;
  publish("Wallet", 25, 0);
  publish("Morpho", 100, 40);
  publish("Morpho", 80, 20);

  expect(store.getState()).toMatchObject({
    totalSupplied: 105,
    totalBorrowed: 20,
    totalNet: 85,
    loadedProtocolCount: 2,
  });
});

it("counts a successful empty protocol and removes its old amounts", () => {
  const store = createDashboardTotalsStore(true);
  const publish = store.getState().setProtocolTotals;
  publish("Morpho", 100, 40);
  publish("Morpho", 0, 0);

  expect(store.getState()).toMatchObject({
    totalSupplied: 0,
    totalBorrowed: 0,
    totalNet: 0,
    loadedProtocolCount: 1,
  });
});

it("does not notify subscribers when a protocol publishes the same amounts", () => {
  const store = createDashboardTotalsStore(true);
  const notify = vi.fn();
  const unsubscribe = store.subscribe(notify);
  const publish = store.getState().setProtocolTotals;
  publish("Morpho", 100, 40);
  publish("Morpho", 100, 40);
  expect(notify).toHaveBeenCalledOnce();
  unsubscribe();
});

it("includes visible partial balances without counting the source as complete", () => {
  const store = createDashboardTotalsStore(true);
  const publish = store.getState().setProtocolTotals;
  publish("Uniswap", 42, 0, false);
  expect(store.getState()).toMatchObject({ totalSupplied: 42, loadedProtocolCount: 0 });
  publish("Uniswap", 42, 0);
  expect(store.getState()).toMatchObject({ totalSupplied: 42, loadedProtocolCount: 1 });
});

it("retains the last usable figure when a protocol publishes a non-finite USD valuation", () => {
  const store = createDashboardTotalsStore(true);
  const publish = store.getState().setProtocolTotals;
  publish("Aave", 15, 5);
  publish("Wallet", 10, 0);
  publish("Aave", NaN, 7);
  expect(store.getState()).toMatchObject({ totalSupplied: 25, totalBorrowed: 7, totalNet: 18, loadedProtocolCount: 1 });
});
