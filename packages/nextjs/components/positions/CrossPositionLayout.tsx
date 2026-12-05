import { type ReactNode } from "react";
import { TokenRow } from "./TokenRow";
import type { PositionGroup, TokenPosition } from "~~/types/positions";

type PositionRenderer = (token: TokenPosition, index: number) => ReactNode;

interface CrossPositionLayoutProps {
  group: PositionGroup;
  renderCollateral?: PositionRenderer;
  renderDebt?: PositionRenderer;
}

/** All collaterals in a cross-margin account back its outstanding debts. */
export function CrossPositionLayout({ group, renderCollateral, renderDebt }: CrossPositionLayoutProps) {
  const hasBothSides = group.collaterals.length > 0 && group.debts.length > 0;
  return (
    <div className={`grid gap-3 ${hasBothSides ? "xl:grid-cols-2" : ""}`}>
      {group.collaterals.length > 0 && (
        <section className="min-w-0 space-y-1">
          <h4 className="text-sm font-semibold">Supplied</h4>
          {group.collaterals.map((token, index) =>
            renderCollateral ? (
              renderCollateral(token, index)
            ) : (
              <TokenRow key={token.address} token={token} type="collateral" adlActive={group.automation?.adlActive} />
            ),
          )}
        </section>
      )}
      {group.debts.length > 0 && (
        <section className="min-w-0 space-y-1">
          <h4 className="text-sm font-semibold">Borrowed</h4>
          {group.debts.map((token, index) =>
            renderDebt ? (
              renderDebt(token, index)
            ) : (
              <TokenRow key={token.address} token={token} type="debt" adlActive={group.automation?.adlProtected} />
            ),
          )}
        </section>
      )}
    </div>
  );
}

interface CrossPositionActionsProps {
  onSupply: () => void;
  onBorrow?: () => void;
  onLoop: () => void;
  canLoop: boolean;
  loopTitle: string;
  children?: ReactNode;
}

export function CrossPositionActions({
  onSupply,
  onBorrow,
  onLoop,
  canLoop,
  loopTitle,
  children,
}: CrossPositionActionsProps) {
  const buttonClass =
    "min-h-9 rounded border border-base-content/20 bg-base-200 px-3 text-sm font-medium hover:border-base-content/50 focus-visible:outline disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      {children}
      <div role="group" aria-label="Position actions" className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={buttonClass} onClick={onSupply}>
          Supply
        </button>
        {onBorrow && (
          <button type="button" className={buttonClass} onClick={onBorrow}>
            Borrow
          </button>
        )}
        <button type="button" className={buttonClass} onClick={onLoop} disabled={!canLoop} title={loopTitle}>
          Loop
        </button>
      </div>
    </div>
  );
}
