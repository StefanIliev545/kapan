import { useCallback, useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PositionDialog } from "~~/components/modals/common/PositionDialog";
import { MorphoLoanActionStrip } from "../MorphoLoanActions";

afterEach(cleanup);

it("keeps the protocol's move handlers and availability on the correct side of the loan", () => {
  const moveCollateral = vi.fn();
  const refinance = vi.fn();
  const swapDebt = vi.fn();
  const props = {
    collateralActions: [{ key: "move", label: "Move", onClick: moveCollateral }],
    debtActions: [
      { key: "move", label: "Move", onClick: refinance, disabled: true, title: "Switch wallet network" },
      { key: "swap", label: "Swap", onClick: swapDebt },
    ],
  };
  render(<MorphoLoanActionStrip {...props} />);
  const collateral = within(screen.getByRole("group", { name: "Collateral actions" }));
  const debt = within(screen.getByRole("group", { name: "Debt actions" }));
  fireEvent.click(collateral.getByRole("button", { name: "Move collateral" }));
  expect(moveCollateral).toHaveBeenCalledOnce();
  const disabled = debt.getByRole("button", { name: "Refinance debt" });
  expect(disabled).toBeDisabled();
  expect(disabled).toHaveAttribute("title", "Switch wallet network");
  fireEvent.click(disabled);
  expect(refinance).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Swap debt" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Borrow more" })).not.toBeInTheDocument();
});

it("returns focus to the direct repay button after the preview closes", () => {
  function Loan() {
    const [repaying, setRepaying] = useState(false);
    const props = {
      collateralActions: [],
      debtActions: [{ key: "repay", label: "Repay", onClick: () => setRepaying(true) }],
    };
    const close = useCallback(() => setRepaying(false), []);
    return <>
      <MorphoLoanActionStrip {...props} />
      {repaying && (
        <PositionDialog label="Repay USDC" awaitingWallet={false} onClose={close}>
          <button type="button" onClick={close}>Cancel</button>
        </PositionDialog>
      )}
    </>;
  }
  render(<Loan />);
  const opener = screen.getByRole("button", { name: "Repay debt" });
  fireEvent.click(opener);
  const dialog = screen.getByRole("dialog", { name: "Repay USDC" });
  within(dialog).getByRole("button", { name: "Cancel" }).focus();
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(dialog).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});
