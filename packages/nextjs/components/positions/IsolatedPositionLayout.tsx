import { FC, ReactNode } from "react";
import type { PositionGroup, TokenPosition } from "~~/types/positions";
import { TokenRow } from "./TokenRow";
import { PositionHealthBadge } from "./PositionHealthBadge";

/** Render function signature for custom position row rendering */
type PositionRenderer = (token: TokenPosition, index: number) => ReactNode;

interface IsolatedPositionLayoutProps {
  group: PositionGroup;
  /** Custom renderer for collateral rows. Falls back to TokenRow when not provided. */
  renderCollateral?: PositionRenderer;
  /** Custom renderer for debt rows. Falls back to TokenRow when not provided. */
  renderDebt?: PositionRenderer;
  /**
   * Full custom collateral content. Takes priority over renderCollateral.
   * Use this when the protocol view controls its own iteration over native data.
   */
  collateralContent?: ReactNode;
  /**
   * Full custom debt content. Takes priority over renderDebt.
   * Use this when the protocol view controls its own iteration over native data.
   * Pass null to render nothing in the debt column (e.g. supply-only positions).
   */
  debtContent?: ReactNode;
  /** Optional custom header content (replaces default label + health badge) */
  header?: ReactNode;
  /** Optional content under both columns, e.g. the LTV line of the market */
  footer?: ReactNode;
  /** Override the grid container className (default: "grid grid-cols-1 gap-2 md:grid-cols-2") */
  gridClassName?: string;
  /** Additional className for the outer container */
  className?: string;
}

/**
 * Layout for "isolated" topology protocols (Morpho, Vesu).
 *
 * In isolated markets, each market has exactly 1 collateral and 1 debt asset.
 * Displays the market label and health badge at the top, with collateral and
 * debt side-by-side below.
 *
 * Supports three rendering modes per column (in priority order):
 * 1. collateralContent/debtContent - Full custom ReactNode content
 * 2. renderCollateral/renderDebt - Render function per token
 * 3. Default TokenRow rendering
 */
export const IsolatedPositionLayout: FC<IsolatedPositionLayoutProps> = ({
  group,
  renderCollateral,
  renderDebt,
  collateralContent,
  debtContent,
  header,
  footer,
  gridClassName,
  className,
}) => {
  const collateral = group.collaterals[0];
  const debt = group.debts[0];

  // Resolve collateral content (priority: content slot > render function > TokenRow)
  const collateralBody = collateralContent !== undefined ? collateralContent : (
    collateral ? (
      renderCollateral ? renderCollateral(collateral, 0) : (
        <TokenRow
          token={collateral}
          type="collateral"
          adlActive={group.automation?.adlActive}
        />
      )
    ) : (
      <p className="text-k-muted m-0">Nothing supplied</p>
    )
  );

  // Resolve debt content (priority: content slot > render function > TokenRow)
  const debtBody = debtContent !== undefined ? debtContent : (
    debt ? (
      renderDebt ? renderDebt(debt, 0) : (
        <TokenRow token={debt} type="debt" adlActive={group.automation?.adlProtected} />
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

      {/* Side-by-side collateral and debt */}
      {/* One collateral and one debt, side by side from 760px. Each side gets its own column
          so the "You supply" / "You owe" labels and the divider match the pooled protocols. */}
      <div className={gridClassName ?? "tablet:grid-cols-2 grid grid-cols-1"}>
        <div className="tablet:border-k-line tablet:border-r tablet:pr-7 min-w-0">
          <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You supply</h4>
          {collateralBody}
        </div>
        {debtBody !== null && (
          <div className="border-k-line tablet:mt-0 tablet:border-t-0 tablet:pl-7 tablet:pt-0 mt-6 min-w-0 border-t pt-6">
            <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You owe</h4>
            {debtBody}
          </div>
        )}
      </div>
      {footer}
    </div>
  );
};
