import { describe, expect, it } from "vitest";
import { computeRefinanceHealthFactor } from "../refinanceHealth";

const BTC = "0xAAAA";
const ETH = "0xBBBB";
const lltvs = { "0xaaaa": 7800, "0xbbbb": 7700 };

describe("computeRefinanceHealthFactor", () => {
  it("uses the collateral that moves and the destination's limit", () => {
    // $59,040.41 * 78% / $27,400
    expect(computeRefinanceHealthFactor([{ address: BTC, amount: 1.25, usd: 59040.41 }], lltvs, 27400)).toBeCloseTo(1.681, 3);
  });

  it("weights each collateral by its own limit", () => {
    const moved = [
      { address: ETH, amount: 24, usd: 45561.6 },
      { address: BTC, amount: 0.15, usd: 7084.85 },
    ];
    expect(computeRefinanceHealthFactor(moved, lltvs, 16500)).toBeCloseTo((45561.6 * 0.77 + 7084.85 * 0.78) / 16500, 6);
  });

  it("falls when less collateral moves", () => {
    const all = computeRefinanceHealthFactor([{ address: BTC, amount: 2, usd: 200 }], lltvs, 100)!;
    const half = computeRefinanceHealthFactor([{ address: BTC, amount: 1, usd: 100 }], lltvs, 100)!;
    expect(half).toBeCloseTo(all / 2, 10);
  });

  it("is null until there is both debt and collateral", () => {
    expect(computeRefinanceHealthFactor([], lltvs, 100)).toBeNull();
    expect(computeRefinanceHealthFactor([{ address: BTC, amount: 1, usd: 100 }], lltvs, 0)).toBeNull();
    expect(computeRefinanceHealthFactor([{ address: BTC, amount: 0, usd: 0 }], lltvs, 100)).toBeNull();
  });

  it("is null when a price or a limit is missing, rather than guessing", () => {
    const btc = { address: BTC, amount: 1, usd: 100 };
    expect(computeRefinanceHealthFactor([{ ...btc, usd: 0 }], lltvs, 100)).toBeNull();
    expect(computeRefinanceHealthFactor([btc], {}, 100)).toBeNull();
    expect(computeRefinanceHealthFactor([btc], { "0xaaaa": 0 }, 100)).toBeNull();
    expect(computeRefinanceHealthFactor([btc, { address: "0xCCCC", amount: 1, usd: 5 }], lltvs, 100)).toBeNull();
  });
});
