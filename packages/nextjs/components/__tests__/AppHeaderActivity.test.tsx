import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppHeader } from "../AppHeader";
import { PendingOrdersDrawer } from "../common/PendingOrdersDrawer";
import type { BridgeHistoryEntry } from "~~/utils/bridgeHistory";

const state = vi.hoisted(() => ({ bridges: [] as BridgeHistoryEntry[], refetch: vi.fn(), refreshBridges: vi.fn() }));
vi.mock("../common/WalletButton", () => ({ WalletButton: () => <button>Account menu</button> }));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: "0xa" }), useChainId: () => 8453 }));
vi.mock("~~/hooks/useBridgeHistory", () => ({
  useBridgeHistory: () => ({ bridges: state.bridges, pendingCount: state.bridges.length, refreshBridges: state.refreshBridges }),
}));
vi.mock("~~/hooks/useConditionalOrders", () => ({
  useConditionalOrders: () => ({ orders: [], activeCount: 0, isAvailable: false, refetch: state.refetch }),
}));
vi.mock("~~/hooks/useConditionalOrderEvents", () => ({ useConditionalOrderEvents: vi.fn() }));
vi.mock("~~/hooks/scaffold-eth", () => ({ useDeployedContractInfo: () => ({}) }));
vi.mock("~~/hooks/useTokenInfo", () => ({ useTokenInfo: () => new Map() }));

const headerWithActivity = <AppHeader activity={<PendingOrdersDrawer />} />;

afterEach(() => {
  cleanup();
  state.bridges = [];
});

it("keeps the Orders destination visible when there is no recent activity", () => {
  render(headerWithActivity);
  const header = within(screen.getByRole("banner"));
  expect(header.getByRole("link", { name: "Kapan Finance home" })).toHaveAttribute("href", "/");
  expect(header.getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/orders");
  expect(header.queryByRole("button", { name: /Recent orders and bridges/ })).toBeNull();
});

it("opens the phone menu and returns focus to its button when Escape is pressed on a destination", () => {
  render(<AppHeader />);
  const header = within(screen.getByRole("banner"));
  const button = header.getByRole("button", { name: "Workspace menu" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button);
  const nav = within(header.getByRole("navigation", { name: "Workspace navigation" }));
  expect(nav.getAllByRole("link").map(link => link.textContent)).toEqual(["Positions", "Markets", "Orders"]);
  const markets = nav.getByRole("link", { name: "Markets" });
  markets.focus();
  fireEvent.keyDown(markets, { key: "Escape" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveFocus();
  fireEvent.click(button);
  fireEvent.click(header.getByRole("button", { name: "Account menu" }));
  expect(button).toHaveAttribute("aria-expanded", "false");
});

it("opens bridge history from the header and returns focus on Escape or Close", () => {
  state.bridges = [{
    routeId: "pending-bridge", status: "pending", createdAt: Date.now(),
    fromChainId: 8453, toChainId: 42161, fromTokenSymbol: "USDC", toTokenSymbol: "USDC",
    fromAmount: "20", toAmount: "19.9",
  }];
  render(headerWithActivity);
  const header = within(screen.getByRole("banner"));
  const trigger = header.getByRole("button", { name: "Recent orders and bridges, 1 active" });
  fireEvent.click(trigger);
  const panel = within(header.getByRole("dialog", { name: "Recent orders and bridges" }));
  expect(panel.getByText("19.9 USDC")).toBeInTheDocument();
  expect(panel.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/orders");
  expect(panel.getByRole("button", { name: "Close recent activity" })).toHaveFocus();
  fireEvent.click(panel.getByRole("button", { name: "Refresh recent activity" }));
  expect(state.refreshBridges).toHaveBeenCalledOnce();
  expect(state.refetch).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(trigger);
  fireEvent.click(header.getByRole("button", { name: "Close recent activity" }));
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  fireEvent.pointerDown(header.getByRole("link", { name: "Markets" }));
  expect(header.queryByRole("dialog")).toBeNull();
});
