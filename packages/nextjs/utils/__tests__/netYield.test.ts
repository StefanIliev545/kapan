import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { calculateNetYieldMetrics, fixedYieldMaturity } from "../netYield";
import { calculateNetApyAndYield, formatYield30dDisplay } from "~~/components/modals/multiplyEvmHelpers";
import type { ExternalYield } from "~~/hooks/useExternalYields";

const address = "0x00000000000000000000000000000000000000ab";
const expiry = new Date("2026-01-11T00:00:00Z");
const fixed: ExternalYield = { address, symbol: "PT", name: "PT", apy: 10, fixedApy: 10, source: "pendle", metadata: { expiry } };
const asset = { address, symbol: "PT", decimals: 18, icon: "", balance: 0, rawBalance: 0n } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});
afterEach(() => vi.useRealTimers());

it("accepts a maturity only from a matching Pendle contract with a valid date", () => {
  expect(fixedYieldMaturity(address.toUpperCase(), fixed)).toBe(expiry);
  expect(fixedYieldMaturity("0xdead", fixed)).toBeUndefined();
  expect(fixedYieldMaturity(address, { ...fixed, source: "maple" })).toBeUndefined();
  expect(fixedYieldMaturity(address, { ...fixed, metadata: { expiry: new Date(NaN) } })).toBeUndefined();
});

it("limits only the maturing yield while ongoing supply and borrow accrue for the full horizon", () => {
  const result = calculateNetYieldMetrics([
    { balance: 365, currentRate: 10, yieldMaturity: expiry },
    { balance: 365, currentRate: 10 },
  ], [{ balance: 365, currentRate: 10 }]);
  expect(result.netYield30d).toBeCloseTo(1);
  expect(result.netAnnualYield).toBeCloseTo(36.5);
  vi.setSystemTime(expiry);
  expect(calculateNetYieldMetrics(
    [{ balance: 365, currentRate: 10, yieldMaturity: expiry }],
    [{ balance: 365, currentRate: 10 }],
  ).netYield30d).toBeCloseTo(-3);
  expect(calculateNetYieldMetrics([{ balance: 365, currentRate: -10 }], []).netYield30d).toBeCloseTo(-3);
});

it("shows a signed expense in the leverage preview and separates zero and unavailable rates", () => {
  const metrics = { totalCollateralUsd: 730, debtUsd: 365, ltv: 50, liquidationPrice: 1, healthFactor: 1.5, totalCollateralTokens: 2 };
  const preview = (supply: Record<string, number>, borrow: Record<string, number>) =>
    calculateNetApyAndYield(asset, asset, metrics, supply, borrow, expiry);
  expect(formatYield30dDisplay(preview({ [address]: 10 }, { [address]: 10 }).netYield30d)).toBe("-$1.00");
  expect(preview({}, { [address]: 10 }).netYield30d).toBeNull();
  expect(preview({ [address]: 0 }, {}).netYield30d).toBeNull();
  expect(preview({ [address]: 0 }, { [address]: 0 }).netYield30d).toBe(0);
});
