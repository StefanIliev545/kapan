import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OrdersPage from "../page";

const state = vi.hoisted(() => ({ address: "", available: true, loading: false, error: false, refetch: vi.fn() }));

vi.mock("wagmi", () => ({ useAccount: () => ({ address: state.address }), useChainId: () => 42161 }));
vi.mock("~~/hooks/useTokenInfo", () => ({ useTokenInfo: () => new Map() }));
vi.mock("~~/hooks/scaffold-eth", () => ({ useDeployedContractInfo: () => ({}) }));
vi.mock("~~/hooks/useConditionalOrders", () => ({
  useConditionalOrders: () => ({
    orders: [], isAvailable: state.available, isLoading: state.loading, isError: state.error, refetch: state.refetch,
  }),
  ConditionalOrderStatus: {}, PROTOCOL_IDS: {},
}));

describe("Orders", () => {
  beforeEach(() => {
    Object.assign(state, { address: "0xabc", available: true, loading: false, error: false });
    state.refetch.mockClear();
  });

  it("opens positions on the same EVM network and offers a named refresh control", () => {
    render(<OrdersPage />);
    expect(screen.getByRole("link", { name: "Choose a position" }).getAttribute("href")).toBe("/app?network=arbitrum");
    fireEvent.click(screen.getByRole("button", { name: "Refresh orders" }));
    expect(state.refetch).toHaveBeenCalledOnce();
  });

  it("distinguishes a missing EVM wallet, an unavailable deployment, and a failed history read", () => {
    state.address = "";
    const view = render(<OrdersPage />);
    expect(screen.getByText(/Connect an EVM wallet/)).toBeTruthy();
    state.address = "0xabc";
    state.available = false;
    view.rerender(<OrdersPage />);
    expect(screen.getByRole("status").textContent).toContain("unavailable on this network");
    state.available = true;
    state.error = true;
    view.rerender(<OrdersPage />);
    expect(screen.getByRole("alert").textContent).toContain("could not be loaded");
    expect(screen.queryByRole("link", { name: "Choose a position" })).toBeNull();
  });
});
