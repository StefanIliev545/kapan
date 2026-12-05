import { calcADLFlashLoanConfig, calcAutoLevFlashLoanConfig } from "./adlAutomationHelpers";
import { expect, it } from "vitest";

const usd = 10n ** 8n;
const collateral = {
  symbol: "USDC",
  address: "0x0000000000000000000000000000000000000001",
  decimals: 6,
  rawBalance: 1000n * 10n ** 6n,
  balance: 1000,
  icon: "",
  price: usd,
} as const;

it("sizes deleverage and leverage in the selected debt token units for a multi-asset account", () => {
  const debtPrice = 2000n * usd;
  // At $1,000 collateral, moving from 60% to 50% is $200 per chunk before the 3x buffer.
  expect(calcADLFlashLoanConfig(collateral, 1000n * usd, 400n * usd, 6000, 5000, 1, 18, debtPrice)).toMatchObject({
    amount: 600_000_000n,
    perChunkBuyAmount: 3n * 10n ** 17n,
  });
  // 50% target and 2x buffer require $2,000, or exactly one unit of the debt token.
  expect(calcAutoLevFlashLoanConfig(collateral, 1000n * usd, 400n * usd, 2000, 5000, 1, 18, debtPrice)).toMatchObject({
    amount: 10n ** 18n,
  });
  expect(calcADLFlashLoanConfig(collateral, 1000n * usd, 400n * usd, 6000, 5000, 1, 18, undefined)).toBeNull();
  expect(calcAutoLevFlashLoanConfig(collateral, 1000n * usd, 0n, 2000, 5000, 1, 18, 0n)).toBeNull();
});
