import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MorphoLoanActions } from "../MorphoLoanActions";
import { MorphoLoanBalance } from "../MorphoLoanBalance";
import { MorphoPairName } from "../MorphoPairName";

afterEach(cleanup);

describe("funded Morpho loans", () => {
  it("shows both assets with the PT maturity on its own line and preserves the full pair name", () => {
    const { rerender } = render(<MorphoPairName collateral="PT-sUSDai-20NOV2025-(ARB)" debt="USDT" />);
    const pair = screen.getByRole("heading", { name: "PT-sUSDai-20NOV2025-(ARB)/USDT" });
    expect(within(pair).getByText("PT-sUSDai/USDT")).toBeVisible();
    expect(within(pair).getByText("Nov 20, 2025")).toBeVisible();
    rerender(<MorphoPairName collateral="WETH" debt="USDC" />);
    expect(screen.getByRole("heading", { name: "WETH/USDC" })).toHaveTextContent("WETH/USDC");
    expect(screen.queryByText("Nov 20, 2025")).not.toBeInTheDocument();
  });

  it("uses the current handlers and restrictions for the two different move and swap operations", async () => {
    const moveCollateral = vi.fn();
    const refinance = vi.fn();
    const swapDebt = vi.fn();
    const props = {
      pair: "WETH/USDC",
      collateralActions: [{ key: "move", label: "Move", onClick: moveCollateral }],
      debtActions: [
        { key: "move", label: "Move", onClick: refinance },
        { key: "swap", label: "Swap", onClick: swapDebt, disabled: true, title: "Switch wallet network" },
      ],
    };
    const { rerender } = render(<MorphoLoanActions {...props} />);
    const manage = screen.getByRole("button", { name: "Manage WETH/USDC loan" });
    fireEvent.click(manage);
    const menu = await screen.findByRole("dialog", { name: "Manage WETH/USDC" });
    const debtGroup = within(menu).getByRole("group", { name: "Debt" });
    expect(within(menu).queryByRole("button", { name: "Swap collateral" })).not.toBeInTheDocument();
    expect(within(menu).getByRole("button", { name: "Move collateral" })).toHaveFocus();
    const swap = within(debtGroup).getByRole("button", { name: "Swap debt" });
    expect(swap).toBeDisabled();
    expect(swap).toHaveAttribute("title", "Switch wallet network");
    fireEvent.click(swap);
    expect(swapDebt).not.toHaveBeenCalled();

    const nextRefinance = vi.fn(() => expect(manage).toHaveFocus());
    rerender(<MorphoLoanActions {...props} debtActions={[{ key: "move", label: "Move", onClick: nextRefinance }]} />);
    fireEvent.click(within(debtGroup).getByRole("button", { name: "Refinance debt" }));
    expect(nextRefinance).toHaveBeenCalledOnce();
    expect(refinance).not.toHaveBeenCalled();
    expect(moveCollateral).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("restores keyboard focus when dismissed without choosing a transaction", async () => {
    render(<MorphoLoanActions pair="WETH/USDC" collateralActions={[]} debtActions={[{ key: "repay", label: "Repay", onClick: vi.fn() }]} />);
    const manage = screen.getByRole("button", { name: "Manage WETH/USDC loan" });
    manage.focus();
    fireEvent.click(manage);
    const repay = await screen.findByRole("button", { name: "Repay debt" });
    expect(repay).toHaveFocus();
    fireEvent.keyDown(repay, { key: "Escape" });
    await waitFor(() => expect(manage).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("preserves the full token amount and distinguishes an unavailable USD price from a zero balance", () => {
    render(<MorphoLoanBalance side="Debt" position={{
      name: "USDC", tokenBalance: 123456789n, tokenDecimals: 6, tokenPrice: 0n, balance: 0, currentRate: 3.8,
    }} />);
    expect(screen.getByText("123.456789 USDC")).toBeInTheDocument();
    expect(screen.getByText("3.80% APY")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
  });
});
