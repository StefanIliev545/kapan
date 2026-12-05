import { BasePosition, type BasePositionProps } from "../../common/BasePosition";
import { BaseProtocolHeader, type BaseProtocolHeaderProps } from "../../specific/common/BaseProtocolHeader";
import { CrossPositionActions, CrossPositionLayout } from "../CrossPositionLayout";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PositionGroup, TokenPosition } from "~~/types/positions";

vi.mock("../../FiatBalance", () => ({ FiatBalance: () => "$100.00" }));
vi.mock("../../common/PharosGradeBadge", () => ({ PharosGradeBadge: () => null }));
vi.mock("~~/hooks/usePendlePTYields", () => ({ isPTToken: () => false }));
vi.mock("~~/hooks/useWalletConnection", () => ({ useWalletConnection: vi.fn() }));

afterEach(cleanup);

const token: TokenPosition = {
  symbol: "USDC",
  address: "0x1",
  icon: "/logos/usdc.svg",
  decimals: 6,
  rawBalance: 100000000n,
  usdValue: 100,
  priceRaw: 100000000n,
  rate: 3.65,
};
const group: PositionGroup = {
  id: "aave-1",
  protocol: "aave",
  network: "evm",
  topology: "cross",
  chainId: 1,
  collaterals: [token],
  debts: [],
  health: null,
  context: null,
};
const supply: BasePositionProps = {
  icon: token.icon,
  name: token.symbol,
  tokenAddress: token.address,
  tokenDecimals: token.decimals,
  tokenBalance: token.rawBalance,
  tokenPrice: token.priceRaw,
  protocolName: "Aave V3",
  networkType: "evm",
  positionType: "supply",
  currentRate: token.rate,
  actions: [],
};

describe("funded lending rows", () => {
  it("only renders funded sides and keeps borrowing available for a supply-only account", () => {
    const borrow = vi.fn();
    const view = (account: PositionGroup) => (
      <>
        <CrossPositionLayout group={account} />
        <CrossPositionActions
          onSupply={vi.fn()}
          onBorrow={borrow}
          onLoop={vi.fn()}
          canLoop={false}
          loopTitle="No eligible pair"
        />
      </>
    );
    const { rerender } = render(view(group));
    expect(screen.getByRole("heading", { name: "Supplied" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Borrowed" })).toBeNull();
    const actions = within(screen.getByRole("group", { name: "Position actions" }));
    expect(actions.getByRole("button", { name: "Supply" })).toBeVisible();
    expect(actions.getByRole("button", { name: "Loop" })).toBeDisabled();
    fireEvent.click(actions.getByRole("button", { name: "Borrow" }));
    expect(borrow).toHaveBeenCalledOnce();
    rerender(view({ ...group, debts: [token] }));
    expect(screen.getByRole("heading", { name: "Supplied" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Borrowed" })).toBeVisible();
    rerender(view({ ...group, collaterals: [], debts: [token] }));
    expect(screen.queryByRole("heading", { name: "Supplied" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Borrowed" })).toBeVisible();
  });

  it("renders a single balance and yield estimate, and opens an individual asset’s actions", () => {
    const deposit = vi.fn();
    const asset = { ...supply, actions: [{ key: "deposit", label: "Deposit", onClick: deposit }] };
    render(<BasePosition {...asset} />);
    expect(screen.getByText("Balance")).toBeVisible();
    expect(screen.getByText("$100.00")).toBeVisible();
    expect(screen.getByText("Est. 30d yield")).toBeVisible();
    expect(screen.getByText("$0.30")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Deposit" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show USDC supply actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Deposit" }));
    expect(deposit).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Hide USDC supply actions" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("protocol heading", () => {
  it("separates the markets, disclosure and external protocol controls and preserves unavailable values", () => {
    const props: BaseProtocolHeaderProps = {
      protocolName: "Aave V3",
      protocolIcon: "/logos/aave.svg",
      protocolUrl: "https://app.aave.com",
      isCollapsed: false,
      isMarketsOpen: false,
      hasPositions: true,
      onToggleCollapsed: vi.fn(),
      onToggleMarkets: vi.fn(),
      metrics: [
        { label: "Net value", type: "currency", value: 0 },
        { label: "Net annual rate", value: null, type: "apy" },
      ],
    };
    const { rerender } = render(<BaseProtocolHeader {...props} />);
    expect(screen.getByRole("heading", { name: "Aave V3" })).toBeVisible();
    const link = screen.getByRole("link", { name: "Aave V3" });
    expect(link).toHaveAttribute("href", props.protocolUrl);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(link);
    const markets = screen.getByRole("button", { name: "Markets" });
    fireEvent.click(markets);
    expect(props.onToggleMarkets).toHaveBeenCalledOnce();
    expect(props.onToggleCollapsed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Collapse Aave V3 positions" }));
    expect(props.onToggleCollapsed).toHaveBeenCalledOnce();
    const details = screen.getByRole("button", { name: "Protocol details" });
    const extraMetrics = document.getElementById(details.getAttribute("aria-controls")!);
    expect(extraMetrics).toHaveAttribute("data-open", "false");
    expect(extraMetrics).toHaveTextContent("Net annual rate");
    expect(extraMetrics).not.toHaveTextContent("Net value");
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(extraMetrics).toHaveAttribute("data-open", "true");
    expect(props.onToggleCollapsed).toHaveBeenCalledOnce();
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("$0.00")).toBeVisible();
    expect(extraMetrics).toHaveTextContent("—");
    rerender(<BaseProtocolHeader {...props} isCollapsed isMarketsOpen />);
    expect(markets).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(markets);
    expect(props.onToggleCollapsed).toHaveBeenCalledTimes(2);
    expect(props.onToggleMarkets).toHaveBeenCalledOnce();

    rerender(<BaseProtocolHeader {...props} hasPositions={false} />);
    expect(screen.queryByRole("button", { name: "Protocol details" })).toBeNull();
    expect(screen.getByText("Net value").closest("dl")).toHaveAttribute("data-reported", "false");

    const unpriced = props.metrics.map(metric => ({ ...metric, value: null }));
    rerender(<BaseProtocolHeader {...props} metrics={unpriced} />);
    expect(screen.getByText("Net value").closest("dl")).toHaveAttribute("data-reported", "false");
    expect(screen.getByRole("button", { name: "Protocol details" })).toHaveAttribute("aria-expanded", "false");
  });
});
