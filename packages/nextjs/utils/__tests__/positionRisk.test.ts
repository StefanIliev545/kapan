import { expect, it } from "vitest";
import { getMorphoMarketRisk } from "../morpho/positionRisk";
import { calculateLoanRisk, PositionManager } from "../position";

const input = {
  collateralBalance: 5n * 10n ** 18n, collateralDecimals: 18,
  borrowBalance: 100_000_000n, borrowDecimals: 6, lltv: 800_000_000_000_000_000n,
};

it("recovers the indexer's oracle valuation from its health factor independently of display prices", () => {
  const market = getMorphoMarketRisk({ ...input, healthFactor: 1.6 });
  const position = new PositionManager(1, 200, 8000, market);
  expect(position.previewRisk()).toEqual({ healthFactor: 1.6, ltv: 50 });
  expect(position.previewRisk("Borrow", 60)).toEqual({ healthFactor: 1, ltv: 80 });
  expect(position.previewRisk("Withdraw", 2.5)).toEqual({ healthFactor: 0.8, ltv: 100 });
  expect(position.previewRisk("Deposit", 5)).toEqual({ healthFactor: 3.2, ltv: 25 });
  expect(position.freeBorrowTokens()).toBe(60);
});

it("distinguishes a missing oracle observation from zero debt and from zero collateral", () => {
  const position = new PositionManager(0, 0, 8000, getMorphoMarketRisk({ ...input, collateralValueInLoanUnits: 0n }));
  expect(position.previewRisk()).toEqual({ healthFactor: null, ltv: null });
  expect(position.previewRisk("Repay", 1)).toEqual({ healthFactor: null, ltv: null });
  expect(position.previewRisk("Repay", 100)).toEqual({ healthFactor: Infinity, ltv: 0 });
  expect(position.freeBorrowTokens()).toBeNull();
  const unsecured = new PositionManager(0, 100, 8000, getMorphoMarketRisk({ ...input, collateralBalance: 0n }));
  expect(unsecured.previewRisk()).toEqual({ healthFactor: 0, ltv: null });
});

it("keeps the origination limit separate from health and requires a price for USD projections", () => {
  const aggregate = new PositionManager(200, 100, 7500);
  expect(aggregate.freeBorrowTokens(2)).toBe(25);
  expect(aggregate.previewRisk()).toEqual({ healthFactor: null, ltv: 50 });
  expect(aggregate.previewRisk("Repay", 5)).toEqual({ healthFactor: null, ltv: null });
  expect(calculateLoanRisk(200, 100, 0.85)).toEqual({ healthFactor: 1.7, ltv: 50 });
});
