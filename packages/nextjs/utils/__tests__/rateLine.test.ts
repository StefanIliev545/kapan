import { describe, expect, it } from "vitest";
import { describeRateLine, layoutAcross, layoutDown } from "../rateLine";

const venus = { id: "venus", name: "Venus", rate: 3.94 };
const aave = { id: "aave", name: "Aave", rate: 4.62 };
const morpho = { id: "morpho", name: "Morpho", rate: 4.95 };

describe("layoutAcross", () => {
  it("places rates in order and leaves 17% of the range empty at both ends", () => {
    const { points } = layoutAcross([morpho, venus, aave], "venus", "morpho");
    expect(points.map(p => p.id)).toEqual(["venus", "aave", "morpho"]);
    // 0.17 / 1.34 of the padded range on each side
    expect(points[0].x).toBeCloseTo((0.17 / 1.34) * 100, 5);
    expect(points[2].x).toBeCloseTo(100 - (0.17 / 1.34) * 100, 5);
  });

  it("draws the gold stretch between you and best", () => {
    const { points, gap } = layoutAcross([morpho, venus, aave], "venus", "morpho");
    expect(gap).toEqual({ left: points[0].x, width: points[2].x - points[0].x });
  });

  it("shows no stretch when you already have the best rate", () => {
    expect(layoutAcross([morpho, venus], "venus", "venus").gap).toBeNull();
  });

  it("makes you and best larger than the rest", () => {
    const { points } = layoutAcross([morpho, venus, aave], "venus", "morpho", 60);
    expect(points.map(p => p.size)).toEqual([60, 48, 60]);
    expect(points.map(p => p.role)).toEqual(["best", undefined, "you"]);
  });

  it("puts the labels of two close rates on opposite sides, and nudges the circles when they touch", () => {
    const close = { id: "spark", name: "Spark", rate: 4.63 };
    const { points } = layoutAcross([venus, aave, close, morpho], "venus", "morpho", 60);
    const [a, b] = [points[1], points[2]];
    expect(a.labelAbove).not.toBe(b.labelAbove);
    expect(a.dy).toBeLessThan(0);
    expect(b.dy).toBeGreaterThan(0);
  });

  it("centres the points when every rate is the same, instead of dividing by zero", () => {
    const { points, gap } = layoutAcross([venus, { ...aave, rate: 3.94 }], "venus", "aave");
    expect(points.every(p => p.x === 50)).toBe(true);
    expect(gap).toBeNull();
  });

  it("ignores rates that are not numbers", () => {
    const { points } = layoutAcross([venus, { ...aave, rate: Number.NaN }], "venus", "aave");
    expect(points.map(p => p.id)).toEqual(["venus"]);
  });
});

describe("layoutDown", () => {
  it("lists the cheapest first and keeps rows apart", () => {
    const { rows, height } = layoutDown([morpho, venus, aave], "venus", "morpho", 56);
    expect(rows.map(p => p.id)).toEqual(["venus", "aave", "morpho"]);
    expect(rows[0].y).toBe(0);
    expect(rows[1].y - rows[0].y).toBeGreaterThanOrEqual(56);
    expect(rows[2].y - rows[1].y).toBeGreaterThanOrEqual(56);
    expect(height).toBe(rows[2].y + 52);
  });

  it("returns nothing to draw for an empty list", () => {
    expect(layoutDown([])).toEqual({ rows: [], height: 0, gap: null });
  });
});

describe("describeRateLine", () => {
  it("says what you pay and what the others charge", () => {
    expect(describeRateLine([morpho, venus], "venus", "morpho")).toBe(
      "You pay 4.95 percent on Morpho. Venus charges 3.94 percent, the lowest.",
    );
  });
});
