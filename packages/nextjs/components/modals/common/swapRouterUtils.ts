import type { SwapRouter } from "./swapConfigTypes";
import { applySlippageReduction } from "~~/utils/slippage";

/**
 * Resolves the swap router when the currently selected one is unavailable on the chain.
 * Uses a per-current fallback table (keep the user's preference where possible) instead of
 * nested ternaries. Returns `current` unchanged when it's available.
 *
 * Extracted from useCollateralSwapConfig + useClosePositionConfig, which had byte-identical
 * copies. NOTE: debtSwapHelpers.resolveAvailableRouter intentionally differs (flat order,
 * nullable return) — do not fold it in here without re-verifying debt-swap behavior.
 */
export function resolveSwapRouter(current: SwapRouter, kyber: boolean, oneInch: boolean, pendle: boolean): SwapRouter {
  const fallbackOrder: Record<SwapRouter, SwapRouter[]> = {
    kyber: ["1inch", "pendle", "kyber"],
    "1inch": ["kyber", "pendle", "1inch"],
    pendle: ["kyber", "1inch", "pendle"],
  };

  const isAvailable: Record<SwapRouter, boolean> = {
    kyber,
    "1inch": oneInch,
    pendle,
  };

  if (isAvailable[current]) {
    return current;
  }

  const candidates = fallbackOrder[current];
  return candidates.find(r => isAvailable[r]) ?? current;
}

/**
 * Extracts swap data and validates adapter availability for the given router.
 * Returns null if the required data is missing.
 */
export function extractSwapDataForRouter(
  swapRouter: SwapRouter,
  oneInchQuote: { dstAmount: string; tx: { data: string } } | undefined,
  pendleQuote: { data: { amountTokenOut?: string; amountPtOut?: string }; transaction: { data: string } } | undefined,
  activeAdapter: { address: string } | undefined,
  pendleAdapter: { address: string } | undefined,
  slippage: number,
): { swapData: string; minOut: string } | null {
  if (!(swapRouter === "pendle" ? pendleAdapter : activeAdapter)) return null;
  const swapData = swapRouter === "pendle" ? pendleQuote?.transaction.data : oneInchQuote?.tx.data;
  const output =
    swapRouter === "pendle"
      ? pendleQuote?.data.amountTokenOut || pendleQuote?.data.amountPtOut
      : oneInchQuote?.dstAmount;
  if (!swapData || !output || !/^\d+$/.test(output)) return null;
  const minimum = applySlippageReduction(BigInt(output), slippage);
  return minimum > 0n ? { swapData, minOut: minimum.toString() } : null;
}
