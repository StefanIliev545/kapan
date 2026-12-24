import { describe, expect, it } from "vitest";
import { PositionManager } from "../position";

describe("PositionManager.healthFactor", () => {
  it("reaches 1 exactly at the liquidation threshold", () => {
    expect(new PositionManager(10_000, 8_799, 8300, 8799).healthFactor()).toBeCloseTo(1);
  });

  it("applies the threshold instead of comparing raw collateral to debt", () => {
    // $33,570 WETH against $21,500 USDC at 87.99%: raw collateral / debt would claim 1.56
    expect(new PositionManager(33_570, 21_500, 8300, 8799).healthFactor()).toBeCloseTo(1.374, 3);
  });

  it("falls back to the borrow limit, which understates safety", () => {
    expect(new PositionManager(10_000, 5_000, 7500).healthFactor()).toBeCloseTo(1.5);
  });

  it("keeps the thresholds when an action is applied", () => {
    const next = new PositionManager(10_000, 5_000, 7500, 8000).apply("Repay", 1_000);
    expect(next.healthFactor()).toBeCloseTo(2);
    expect(next.maxBorrowUsd()).toBeCloseTo(7_500);
  });

  it("reports the no-debt value without a loan", () => {
    expect(new PositionManager(10_000, 0, 7500, 8000).healthFactor()).toBe(10);
  });

  it("carries both ratios through fromPositions", () => {
    const position = PositionManager.fromPositions([{ balance: 1_000 }], [{ balance: -500 }], 7000, 8600);
    expect(position.healthFactor()).toBeCloseTo(1.72);
    expect(position.freeBorrowUsd()).toBeCloseTo(200);
  });
});
