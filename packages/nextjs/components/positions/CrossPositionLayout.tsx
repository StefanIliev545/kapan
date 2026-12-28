import { FC, ReactNode } from "react";
import type { PositionGroup, TokenPosition } from "~~/types/positions";
import { TokenRow } from "./TokenRow";

/** Render function signature for custom position row rendering */
type PositionRenderer = (token: TokenPosition, index: number) => ReactNode;

interface CrossPositionLayoutProps {
  group: PositionGroup;
  /** Custom renderer for collateral (supplied) rows. Falls back to TokenRow when not provided. */
  renderCollateral?: PositionRenderer;
  /** Custom renderer for debt (borrowed) rows. Falls back to TokenRow when not provided. */
  renderDebt?: PositionRenderer;
  /** Optional custom header content */
  header?: ReactNode;
  /** Footer content below collateral list (e.g., "Add Supply" / "Add Loop" buttons) */
  collateralFooter?: ReactNode;
  /** Footer content below debt list (e.g., "Add Borrow" button) */
  debtFooter?: ReactNode;
  /** Additional className for the outer container */
  className?: string;
}

/**
 * Two-column grid layout for "cross" topology protocols (Aave, Compound, Venus).
 *
 * In cross topology, any collateral can back any debt, so we display all
 * collaterals in the left column and all debts in the right column.
 *
 * Accepts optional render props so protocol views can pass in their own
 * interactive SupplyPosition/BorrowPosition components while reusing the layout.
 */
export const CrossPositionLayout: FC<CrossPositionLayoutProps> = ({
  group,
  renderCollateral,
  renderDebt,
  header,
  collateralFooter,
  debtFooter,
  className,
}) => {
  return (
    <div className={className}>
      {header}

      {/* You supply on the left, you owe on the right; stacked under 760px
          (docs/redesign/screens/positions.html, "PositionCard" in HANDOFF.md) */}
      <div className="tablet:grid-cols-2 grid grid-cols-1">
        {/* Collateral column */}
        <div className="tablet:border-k-line tablet:border-r tablet:pr-7 flex min-w-0 flex-col">
          <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You supply</h4>
          <div className="flex flex-col [&>*+*]:border-k-line [&>*+*]:mt-6 [&>*+*]:border-t [&>*+*]:pt-6">
          {group.collaterals.length > 0 ? (
            group.collaterals.map((token, idx) =>
              renderCollateral ? renderCollateral(token, idx) : (
                <TokenRow
                  key={token.address}
                  token={token}
                  type="collateral"
                  adlActive={group.automation?.adlActive}
                />
              )
            )
          ) : (
            <p className="text-k-muted m-0">Nothing supplied</p>
          )}
          </div>
          {collateralFooter && <div className="mt-auto pt-6">{collateralFooter}</div>}
        </div>

        {/* Debt column */}
        <div className="border-k-line tablet:mt-0 tablet:border-t-0 tablet:pl-7 tablet:pt-0 mt-6 flex min-w-0 flex-col border-t pt-6">
          <h4 className="text-k-muted m-0 mb-4 text-[15px] font-normal leading-normal">You owe</h4>
          <div className="flex flex-col [&>*+*]:border-k-line [&>*+*]:mt-6 [&>*+*]:border-t [&>*+*]:pt-6">
          {group.debts.length > 0 ? (
            group.debts.map((token, idx) =>
              renderDebt ? renderDebt(token, idx) : (
                <TokenRow
                  key={token.address}
                  token={token}
                  type="debt"
                  adlActive={group.automation?.adlProtected}
                />
              )
            )
          ) : (
            <p className="text-k-muted m-0">Nothing borrowed</p>
          )}
          </div>
          {debtFooter && <div className="mt-auto pt-6">{debtFooter}</div>}
        </div>
      </div>
    </div>
  );
};
