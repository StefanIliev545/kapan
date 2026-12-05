import {
  DEFAULT_FILTERS,
  type Market,
  aprToApy,
  asPercent,
  compareValues,
  groupMarkets,
  readMarketFilters,
} from "../marketDirectory";
import { describe, expect, it } from "vitest";

const usdc: Market = {
  id: "usdc-a",
  network: "base",
  protocol: "morpho",
  symbol: "USDC",
  collateral: "PT-USDe",
  supply: 4.231,
  borrow: 5.3,
};
const second: Market = { ...usdc, id: "usdc-b", collateral: "WETH", supply: 10, borrow: 2 };

describe("market rate comparisons", () => {
  it("uses only matching rows to rank groups when searching for collateral", () => {
    for (const filters of [
      { ...DEFAULT_FILTERS, q: " Pt-uSDe " },
      { ...DEFAULT_FILTERS, category: "pt" as const },
    ]) {
      const [group] = groupMarkets([usdc, second], filters, "borrow");
      expect(group.symbol).toBe("USDC");
      expect(group.markets).toEqual([usdc]);
      expect(group.borrow).toBe(usdc);
    }
  });

  it("compares the unrounded rate and distinguishes missing data from a quoted zero", () => {
    const empty = { ...usdc, symbol: "ETH", supply: null, borrow: null };
    const close = { ...usdc, supply: 4.232, borrow: 0 };
    const [ranked, unavailable] = groupMarkets([empty, usdc, close], DEFAULT_FILTERS, "borrow");
    expect(ranked.supply).toBe(close);
    expect(ranked.borrow).toBe(close);
    expect(unavailable.borrow).toBeNull();
    expect(compareValues(undefined, 0, true)).toBeGreaterThan(0);
    expect(compareValues(NaN, -1, false)).toBeGreaterThan(0);
  });

  it("filters network before grouping and accepts canonical token aliases", () => {
    const eth = { ...usdc, symbol: "WETH", network: "ethereum" as const };
    const [group] = groupMarkets([eth, usdc], { ...DEFAULT_FILTERS, q: "ETH", network: "ethereum" }, "supply");
    expect(group.symbol).toBe("ETH");
    expect(group.markets).toEqual([eth]);
  });

  it("treats object property names as ordinary search text", () => {
    expect(groupMarkets([usdc], { ...DEFAULT_FILTERS, q: "constructor" }, "supply")).toEqual([]);
  });

  it("normalizes APR, fractional APY, and missing observations consistently", () => {
    expect(aprToApy(5)).toBeCloseTo(5.1267496, 6);
    expect(aprToApy(0)).toBe(0);
    expect(asPercent(0.07)).toBeCloseTo(7);
    expect(asPercent(undefined)).toBeNull();
    expect(asPercent(NaN)).toBeNull();
  });

  it("restores shared filters and ignores unknown network or category values", () => {
    expect(readMarketFilters(new URLSearchParams("network=base&q=ETH&category=pt"))).toEqual({
      network: "base",
      q: "ETH",
      category: "pt",
    });
    expect(readMarketFilters(new URLSearchParams("network=constructor&category=bad"))).toEqual(DEFAULT_FILTERS);
  });
});
