import { FC, ReactNode } from "react";
import type { PositionGroup, TokenPosition } from "~~/types/positions";
import { TokenRow } from "./TokenRow";
import { PositionHealthBadge } from "./PositionHealthBadge";

/** Render function signature for custom position row rendering */
type PositionRenderer = (token: TokenPosition, index: number) => ReactNode;

interface MultiPositionLayoutProps {
  group: PositionGroup;
  /** Custom renderer for collateral rows. Falls back to TokenRow when not provided. */
  renderCollateral?: PositionRenderer;
  /** Custom renderer for debt rows. Falls back to TokenRow when not provided. */
  renderDebt?: PositionRenderer;
  /**
   * Full custom collateral column content. Takes priority over renderCollateral.
   * Use this when the protocol view controls its own iteration over native data.
   */
  collateralContent?: ReactNode;
  /**
   * Full custom debt column content. Takes priority over renderDebt.
   * Use this when the protocol view controls its own iteration over native data.
   */
  debtContent?: ReactNode;
  /** Optional custom header content (replaces default label + health badge) */
  header?: ReactNode;
  /** Optional footer for the collateral column (e.g. "Add Collateral" button) */
  collateralFooter?: ReactNode;
  /** Optional footer for the debt column (e.g. "Borrow" button when no debt) */
  debtFooter?: ReactNode;
  /** Additional className for the outer container */
  className?: string;
}

/**
 * Layout for "multi" topology protocols (Euler sub-accounts).
 *
 * In multi topology, a sub-account has N collateral vaults backing 1 debt.
 * Displays a sub-account label with health badge, then two columns:
 * multiple collateral rows on the left, debt row(s) on the right.
 *
 * Supports three rendering modes (in priority order):
 * 1. collateralContent/debtContent - Full custom ReactNode content
 * 2. renderCollateral/renderDebt - Render function per token
 * 3. Default TokenRow rendering
 */
export const MultiPositionLayout: FC<MultiPositionLayoutProps> = ({
  group,
  renderCollateral,
  renderDebt,
  collateralContent,
  debtContent,
  header,
  collateralFooter,
  debtFooter,
  className,
}) => {
  // Resolve collateral column content
  const collateralBody = collateralContent ?? (
    group.collaterals.length > 0 ? (
      <div className="flex flex-col [&>*+*]:border-k-line [&>*+*]:mt-6 [&>*+*]:border-t [&>*+*]:pt-6">
        {group.collaterals.map((token, idx) =>
          renderCollateral ? renderCollateral(token, idx) : (
            <TokenRow
              key={token.vaultAddress || token.address}
              token={token}
              type="collateral"
              adlActive={group.automation?.adlActive}
            />
          )
        )}
      </div>
    ) : (
      <p className="text-k-muted m-0">Nothing supplied</p>
    )
  );

  // Resolve debt column content
  const debtBody = debtContent ?? (
    group.debts.length > 0 ? (
      group.debts.map((token, idx) =>
        renderDebt ? renderDebt(token, idx) : (
          <TokenRow
            key={token.vaultAddress || token.address}
            token={token}
            type="debt"
            adlActive={group.automation?.adlProtected}
          />
        )
      )
    ) : (
      <p className="text-k-muted m-0">Nothing borrowed</p>
    )
  );

  return (
    <div className={className}>
      {/* Header: either custom or default label + health */}
      {header ?? (
        <div className="mb-5 flex items-center justify-between gap-4">
          {group.label && <span className="font-display text-k-text text-xl font-medium">{group.label}</span>}
          {group.health && <PositionHealthBadge health={group.health} />}
        </div>
      )}

      {/* Two columns: collaterals left, debt right */}
      <div className="tablet:grid-cols-2 grid grid-cols-1">
        {/* Collateral column */}
        <div className="tablet:border-k-line tablet:border-r tablet:pr-7 flex min-w-0 flex-col">
          <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You supply</h4>
          {collateralBody}
          {collateralFooter && <div className="mt-auto pt-6">{collateralFooter}</div>}
        </div>

        {/* Debt column */}
        <div className="border-k-line tablet:mt-0 tablet:border-t-0 tablet:pl-7 tablet:pt-0 mt-6 flex min-w-0 flex-col border-t pt-6">
          <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You owe</h4>
          {debtBody}
          {debtFooter && <div className="mt-auto pt-6">{debtFooter}</div>}
        </div>
      </div>
    </div>
  );
};
