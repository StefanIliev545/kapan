import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MorphoLoanActions } from "../MorphoLoanActions";
import { MorphoLoanBalance } from "../MorphoLoanBalance";
import { MorphoLoanCard } from "../MorphoLoanCard";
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

  it("keeps loan amounts and liquidation risk visible and opens rates and net figures for one loan at a time", () => {
    const collateral = {
      name: "WETH", icon: "/logos/eth.svg", tokenBalance: 10n ** 18n,
      tokenDecimals: 18, tokenPrice: 2000_00000000n, balance: 2000, currentRate: 0,
    };
    const debt = {
      name: "USDC", icon: "/logos/usdc.svg", tokenBalance: 1000_000000n,
      tokenDecimals: 6, tokenPrice: 100000000n, balance: 1000, currentRate: 4,
    };
    const props = {
      collateral, debt, collateralRateKnown: true, currentLtv: 50, liquidationLtv: 86.67,
      metrics: { netBalance: 1000, totalSupplied: 2000, totalBorrowed: 1000, netAnnualYield: -40, netYield30d: -3.29, netApyPercent: -4 },
      manage: <button>Manage loan</button>, marketUrl: "https://app.morpho.org/base/market/example",
    };
    render(<>
      <MorphoLoanCard {...props} automationActive automation={<button>Deleverage threshold met</button>} />
      <MorphoLoanCard {...props} collateral={{ ...collateral, name: "wstETH", tokenPrice: 0n }}
        collateralRateKnown={false} currentLtv={null} />
    </>);
    const priced = within(screen.getByRole("group", { name: "WETH/USDC loan position" }));
    const partial = within(screen.getByRole("group", { name: "wstETH/USDC loan position" }));
    expect(priced.getByTitle("1 WETH")).toBeVisible();
    expect(priced.getByTitle("1000 USDC")).toBeVisible();
    expect(priced.getByText("50.0%")).toBeVisible();
    expect(priced.getByText("Liquidation threshold")).toBeVisible();
    expect(priced.getByText("86.67%")).toBeVisible();
    const toggle = priced.getByRole("button", { name: "Loan details" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(priced.getByText("Annualized at current rates")).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const [label, value] of [
      ["APY", "0.00%"], ["Borrow APY", "4.00%"], ["Net value", "$1.00K"], ["Net APY", "-4.00%"],
      ["Est. net (30d)", "-$3.29"], ["Annualized at current rates", "-$40.00"],
    ]) {
      expect(priced.getByText(label).nextElementSibling).toHaveTextContent(value);
    }
    expect(priced.getByText("-$1.00K")).toHaveAttribute("data-sign", "negative");
    expect(priced.getByText("$2.00K")).toHaveAttribute("data-sign", "positive");
    expect(priced.getByRole("link", { name: "View WETH/USDC on Morpho" })).toHaveAttribute("href", props.marketUrl);
    const partialToggle = partial.getByRole("button", { name: "Loan details" });
    expect(partialToggle).toHaveAttribute("aria-expanded", "false");
    expect(partial.getByTitle("Loan-to-value").parentElement?.nextElementSibling).toHaveTextContent("Unavailable");
    expect(partial.getByText("86.67%")).toBeVisible();
    fireEvent.click(partialToggle);
    for (const label of ["APY", "Net APY", "Net value", "Est. net (30d)"]) {
      expect(partial.getByText(label).nextElementSibling).toHaveTextContent("Unavailable");
    }
    expect(partial.getByText("Borrow APY").nextElementSibling).toHaveTextContent("4.00%");
    const fold = priced.getByRole("button", { name: "Collapse WETH/USDC position" });
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(priced.getByText("86.67%")).toBeVisible();
    expect(priced.getByTitle("Loan-to-value")).toBeVisible();
    expect(priced.getByTitle("1 WETH")).not.toBeVisible();
    expect(priced.getByText("Annualized at current rates")).not.toBeVisible();
    expect(priced.getByRole("button", { name: "Manage loan" })).toBeVisible();
    expect(priced.getByRole("button", { name: "Deleverage threshold met" })).toBeVisible();
    expect(partial.getByTitle("1 wstETH")).toBeVisible();
    fireEvent.click(priced.getByRole("button", { name: "Expand WETH/USDC position" }));
    expect(priced.getByTitle("1 WETH")).toBeVisible();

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
    expect(screen.queryByText(/APY/)).not.toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
  });
});
