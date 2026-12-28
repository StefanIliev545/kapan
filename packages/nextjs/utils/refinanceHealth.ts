import { addrKey } from "~~/utils/address";

/** One collateral token that moves with the debt in a refinance. */
export interface MovedCollateral {
  address: string;
  /** Human-readable amount being moved */
  amount: number;
  /** USD value of that amount (0 when the price is unknown) */
  usd: number;
}

/** Liquidation LTV in basis points, keyed by `addrKey(token)`. */
export type LltvBpsByToken = Record<string, number>;

/**
 * Health factor of the loan a refinance creates on the destination protocol:
 *
 *     sum(moved collateral USD * destination liquidation LTV) / moved debt USD
 *
 * Returns null when it can't be worked out honestly: no debt or collateral picked yet,
 * a price is missing, or the destination's limit for a token is unknown. Callers should show
 * a dash then. Never substitute a default limit, users decide whether to move based on this number.
 *
 * TODO: this covers the moved loan alone. On pooled protocols (Aave, Spark, Venus, Compound) the user
 * may already have collateral or debt that the move merges into; include it once
 * RefinanceModalEvm loads the user's destination account.
 */
export function computeRefinanceHealthFactor(
  moved: MovedCollateral[],
  lltvBpsByToken: LltvBpsByToken,
  debtUsd: number,
): number | null {
  if (!Number.isFinite(debtUsd) || debtUsd <= 0) return null;

  const active = moved.filter(c => c.amount > 0);
  if (active.length === 0) return null;

  let liquidationValueUsd = 0;
  for (const c of active) {
    const lltvBps = lltvBpsByToken[addrKey(c.address)];
    // Gateways report 0 for tokens they can't read or don't accept, so 0 is "unknown" too
    if (!lltvBps || !(c.usd > 0)) return null;
    liquidationValueUsd += (c.usd * lltvBps) / 10_000;
  }
  return liquidationValueUsd / debtUsd;
}
