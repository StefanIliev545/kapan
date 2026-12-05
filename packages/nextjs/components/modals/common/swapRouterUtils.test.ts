import { extractSwapDataForRouter } from "./swapRouterUtils";
import { expect, it } from "vitest";
import { parseAmount } from "~~/utils/validation";

const adapter = { address: "0xa" };
const oneInch = { dstAmount: "1000001", tx: { data: "0xabc" } };
const pendle = { data: { amountTokenOut: "10000000" }, transaction: { data: "0xdef" } };

it("encodes the minimum for the chosen quote, including integer rounding and slippage precision", () => {
  expect(extractSwapDataForRouter("kyber", oneInch, pendle, adapter, adapter, 0.03)).toEqual({
    swapData: "0xabc",
    minOut: "999700",
  });
  expect(extractSwapDataForRouter("pendle", oneInch, pendle, adapter, adapter, 1)).toEqual({
    swapData: "0xdef",
    minOut: "9900000",
  });
  expect(extractSwapDataForRouter("kyber", undefined, pendle, adapter, adapter, 1)).toBeNull();
});

it("accepts exactly representable amounts for six- and zero-decimal assets without rounding", () => {
  expect(parseAmount("3.0000005", 6).isValid).toBe(false);
  expect(parseAmount("3.0000010", 6).value).toBe(3000001n);
  expect(parseAmount("0.9", 0).isValid).toBe(false);
  expect(parseAmount("3", 0).value).toBe(3n);
});
