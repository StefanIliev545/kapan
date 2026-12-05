export type LendingAction = "Borrow" | "Deposit" | "Withdraw" | "Repay";

export interface IsolatedMarketRisk {
  collateralAmount: number;
  debtAmount: number;
  /** Units of the loan token per collateral token, at the market oracle. */
  oraclePrice: number | null;
  /** Fraction of collateral value at which liquidation begins. */
  liquidationLtv: number;
}

export interface LoanRisk {
  healthFactor: number | null;
  ltv: number | null;
}

export function calculateLoanRisk(collateralValue: number | null, debt: number, liquidationLtv?: number): LoanRisk {
  if (!Number.isFinite(debt) || debt < 0) return { healthFactor: null, ltv: null };
  if (debt === 0) return { healthFactor: Infinity, ltv: 0 };
  if (collateralValue === null || !Number.isFinite(collateralValue) || collateralValue < 0) {
    return { healthFactor: null, ltv: null };
  }
  return {
    healthFactor: liquidationLtv !== undefined && liquidationLtv >= 0 && liquidationLtv <= 1
      ? collateralValue * liquidationLtv / debt
      : null,
    ltv: collateralValue > 0 ? debt / collateralValue * 100 : null,
  };
}

export function formatHealthFactor(value: number | null): string {
  if (value === Infinity) return "No debt";
  return value !== null && Number.isFinite(value) ? value.toFixed(2) : "Unavailable";
}

function applyAmount(action: LendingAction, amount: number, collateral: number, debt: number) {
  switch (action) {
    case "Borrow": return { collateral, debt: debt + amount };
    case "Repay": return { collateral, debt: Math.max(0, debt - amount) };
    case "Deposit": return { collateral: collateral + amount, debt };
    case "Withdraw": return { collateral: Math.max(0, collateral - amount), debt };
  }
}

export function isolatedMarketRisk(market: IsolatedMarketRisk, action: LendingAction = "Repay", amount = 0): LoanRisk {
  const { collateral, debt } = applyAmount(action, amount, market.collateralAmount, market.debtAmount);
  const collateralValue = collateral === 0 ? 0 : market.oraclePrice === null ? null : collateral * market.oraclePrice;
  return calculateLoanRisk(collateralValue, debt, market.liquidationLtv);
}

export class PositionManager {
  suppliedUsd: number;
  borrowedUsd: number;
  /** LTV in basis points (e.g., 7700 = 77%). If 0, defaults to 100% (suppliedUsd = max borrow). */
  ltvBps: number;

  constructor(suppliedUsd: number, borrowedUsd: number, ltvBps = 0, readonly isolatedMarket?: IsolatedMarketRisk) {
    this.suppliedUsd = suppliedUsd;
    this.borrowedUsd = borrowedUsd;
    this.ltvBps = ltvBps;
  }

  static fromPositions(
    supplied: { balance: number }[],
    borrowed: { balance: number; collateralValue?: number }[],
    ltvBps = 0,
  ): PositionManager {
    const suppliedTotal = supplied.reduce((acc, p) => acc + p.balance, 0);
    const collateralTotal = borrowed.reduce((acc, p) => acc + (p.collateralValue || 0), 0);
    const totalSupplied = suppliedTotal + collateralTotal;
    const borrowedTotal = borrowed.reduce((acc, p) => acc + Math.abs(p.balance), 0);
    return new PositionManager(totalSupplied, borrowedTotal, ltvBps);
  }

  previewRisk(action: LendingAction = "Repay", amount = 0, tokenUsdPrice = 0): LoanRisk {
    if (!Number.isFinite(amount) || amount < 0) return { healthFactor: null, ltv: null };
    if (this.isolatedMarket) return isolatedMarketRisk(this.isolatedMarket, action, amount);
    if (amount > 0 && !(tokenUsdPrice > 0 && Number.isFinite(tokenUsdPrice))) {
      return { healthFactor: null, ltv: null };
    }
    const { collateral, debt } = applyAmount(action, amount * (tokenUsdPrice || 0), this.suppliedUsd, this.borrowedUsd);
    // Aggregate USD balances alone do not establish the liquidation threshold or prove that debt is zero.
    return { healthFactor: null, ltv: collateral > 0 ? debt / collateral * 100 : null };
  }

  freeBorrowTokens(tokenUsdPrice?: number): number | null {
    if (this.isolatedMarket) {
      const { collateralAmount, debtAmount, oraclePrice, liquidationLtv } = this.isolatedMarket;
      if (oraclePrice === null) return null;
      // Morpho uses the market LLTV for both the borrowing limit and liquidation.
      return Math.max(0, collateralAmount * oraclePrice * liquidationLtv - debtAmount);
    }
    return tokenUsdPrice && tokenUsdPrice > 0 ? this.freeBorrowUsd() / tokenUsdPrice : null;
  }

  utilization(snapshot: PositionManager = this): number {
    return snapshot.suppliedUsd > 0
      ? (snapshot.borrowedUsd / snapshot.suppliedUsd) * 100
      : 0;
  }

  /** Returns the max borrowing power in USD based on LTV (defaults to 100% if not set). */
  maxBorrowUsd(snapshot: PositionManager = this): number {
    // Default to 100% (10000 bps) if LTV not provided
    const effectiveLtvBps = snapshot.ltvBps > 0 ? snapshot.ltvBps : 10000;
    return (snapshot.suppliedUsd * effectiveLtvBps) / 10000;
  }

  /** Returns remaining borrowing capacity in USD (maxBorrow - currentBorrow). */
  freeBorrowUsd(snapshot: PositionManager = this): number {
    return Math.max(0, this.maxBorrowUsd(snapshot) - snapshot.borrowedUsd);
  }
}

export interface PositionSnapshot {
  suppliedUsd: number;
  borrowedUsd: number;
}
