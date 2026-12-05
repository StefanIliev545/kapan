// @vitest-environment jsdom
import { type PropsWithChildren, StrictMode, useEffect } from "react";
import App from "../page";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSetProtocolTotals } from "~~/contexts/DashboardTotalsContext";

const state = vi.hoisted(() => ({
  evmAddress: "0xabc" as string | undefined,
  starknetAddress: undefined as string | undefined,
  starknetChainId: 1n,
  evmChainId: 8453,
  switchChain: vi.fn(),
  realFilter: false,
  ready: true,
  complete: true,
  supply: 100,
  borrow: 25,
  publish: undefined as ((protocol: string, supply: number, borrow: number, complete?: boolean) => void) | undefined,
  renderedSupply: [] as number[],
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({
    address: state.evmAddress,
    chain: { id: state.evmChainId },
  }),
  useSwitchChain: () => ({ switchChain: state.switchChain }),
}));
vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~~/hooks/useAccount", () => ({
  useAccount: () => ({
    viewingAddress: state.starknetAddress,
    chainId: state.starknetChainId,
  }),
}));

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    const source = String(loader);
    const contributes = source.includes("MorphoProtocolView") || source.includes("VesuProtocolView");
    if (!contributes) {
      return () => null;
    }

    return function CachedProtocol() {
      const publish = useSetProtocolTotals();
      const { ready, supply, borrow, complete } = state;
      state.publish = publish;
      useEffect(() => {
        if (ready) {
          publish("Protocol", supply, borrow, complete);
        }
      }, [publish, ready, supply, borrow, complete]);
      return null;
    };
  },
}));

vi.mock("~~/components/layouts/DashboardLayout", () => ({
  DashboardLayout: ({ children }: PropsWithChildren) => children,
}));
vi.mock("~~/components/common/StableArea", () => ({
  default: ({ children }: PropsWithChildren) => children,
}));
vi.mock("~~/components/common/SupportBanner", () => ({ SupportBanner: () => null }));
vi.mock("~~/components/common/ProtocolSkeleton", () => ({ ProtocolSkeleton: () => null }));
vi.mock("~~/components/NetworkFilter", async importOriginal => {
  const actual = await importOriginal<typeof import("~~/components/NetworkFilter")>();
  return {
    NetworkFilter: (props: React.ComponentProps<typeof actual.NetworkFilter>) => {
      if (state.realFilter) {
        return <actual.NetworkFilter {...props} />;
      }

      return (
        <>
          {["base", "arbitrum", "starknet"].map(network => (
            <button key={network} onClick={() => props.onNetworkChange(network)}>
              {network}
            </button>
          ))}
        </>
      );
    },
  };
});
vi.mock("~~/components/dashboard/DashboardMetrics", () => ({
  DashboardMetrics: ({
    totalSupply,
    totalDebt,
    isLoading,
  }: {
    totalSupply: number;
    totalDebt: number;
    isLoading: boolean;
  }) => {
    state.renderedSupply.push(totalSupply);
    return <output data-testid="totals">{`${totalSupply}:${totalDebt}:${isLoading}`}</output>;
  },
}));

function dashboard() {
  return (
    <StrictMode>
      <App />
    </StrictMode>
  );
}

function expectTotals(supply: number, borrow: number, loading = false) {
  for (const output of screen.getAllByTestId("totals")) {
    expect(output.textContent).toBe(`${supply}:${borrow}:${loading}`);
  }
}

beforeEach(() => {
  state.evmAddress = "0xabc";
  state.starknetAddress = undefined;
  state.starknetChainId = 1n;
  state.evmChainId = 8453;
  state.realFilter = false;
  state.switchChain.mockClear();
  localStorage.clear();
  window.history.replaceState(null, "", "/app");
  state.ready = true;
  state.complete = true;
  state.supply = 100;
  state.borrow = 25;
  state.publish = undefined;
  state.renderedSupply = [];
});
afterEach(cleanup);

it("keeps cached child contributions on first mount and remount", () => {
  const first = render(dashboard());
  expectTotals(100, 25);
  first.unmount();
  render(dashboard());
  expectTotals(100, 25);
});

it("shows observed partial balances when no source has finished", () => {
  state.complete = false;
  render(dashboard());
  expectTotals(100, 25);
});

it("does not reset the active EVM portfolio when a Starknet wallet connects", () => {
  const { rerender } = render(dashboard());
  const publisher = state.publish;
  state.starknetAddress = "0xdef";
  state.renderedSupply = [];
  rerender(dashboard());
  expectTotals(100, 25);
  expect(state.publish).toBe(publisher);
  expect(state.renderedSupply).not.toContain(0);
});

it("disconnect clears the portfolio even if a child still has old cached balances", () => {
  const { rerender } = render(dashboard());
  const oldPublisher = state.publish!;
  state.evmAddress = undefined;
  state.renderedSupply = [];
  rerender(dashboard());
  act(() => oldPublisher("Protocol", 999, 9));
  expectTotals(0, 0);
  expect(state.renderedSupply.every(value => value === 0)).toBe(true);
});

it("account switches start empty and ignore late publications from the old scope", () => {
  const { rerender } = render(dashboard());
  const oldPublisher = state.publish!;
  state.evmAddress = "0xdef";
  state.ready = false;
  state.renderedSupply = [];
  rerender(dashboard());
  act(() => oldPublisher("Protocol", 999, 9));
  expectTotals(0, 0, true);
  expect(state.renderedSupply.every(value => value === 0)).toBe(true);

  state.ready = true;
  state.supply = 50;
  state.borrow = 10;
  rerender(dashboard());
  expectTotals(50, 10);
});

it("network switches and returning to cached data use independent totals", () => {
  render(dashboard());
  const oldPublisher = state.publish!;
  state.ready = false;
  fireEvent.click(screen.getByRole("button", { name: "arbitrum" }));
  act(() => oldPublisher("Protocol", 999, 9));
  expectTotals(0, 0, true);

  state.ready = true;
  fireEvent.click(screen.getByRole("button", { name: "base" }));
  expectTotals(100, 25);
});

it("normalizes account casing without discarding the active scope", () => {
  const { rerender } = render(dashboard());
  const publisher = state.publish;
  state.evmAddress = "0xABC";
  rerender(dashboard());
  expectTotals(100, 25);
  expect(state.publish).toBe(publisher);
});

it("keeps the real network filter's pending wallet switch across portfolio scopes", () => {
  state.realFilter = true;
  const { rerender } = render(dashboard());
  fireEvent.click(screen.getByRole("button", { name: "Arbitrum", pressed: false }));

  expect(state.switchChain).toHaveBeenCalledWith({ chainId: 42161 });
  expect(screen.getByRole("button", { name: "Arbitrum", pressed: true })).toBeTruthy();
  expect(new URLSearchParams(window.location.search).get("network")).toBe("arbitrum");

  state.evmChainId = 42161;
  rerender(dashboard());
  expect(screen.getByRole("button", { name: "Arbitrum", pressed: true })).toBeTruthy();
  expectTotals(100, 25);
});

it("scopes Starknet totals to its viewing wallet and chain, not the EVM wallet", () => {
  state.starknetAddress = "0xdef";
  const { rerender } = render(dashboard());
  fireEvent.click(screen.getByRole("button", { name: "starknet" }));
  const publisher = state.publish;
  state.evmAddress = undefined;
  rerender(dashboard());
  expectTotals(100, 25);
  expect(state.publish).toBe(publisher);

  state.starknetChainId = 2n;
  state.ready = false;
  rerender(dashboard());
  expectTotals(0, 0, true);

  state.starknetAddress = undefined;
  rerender(dashboard());
  expectTotals(0, 0);
});

it("places funded protocols above Wallet, preserving each section across price changes", () => {
  state.ready = false;
  const { container } = render(dashboard());
  const sections = () => [...container.querySelectorAll<HTMLElement>("[data-protocol]")];
  const order = () => sections().map(node => node.dataset.protocol);
  const aaveSection = sections().find(node => node.dataset.protocol === "Aave");
  const walletSection = sections()[0];
  expect(order()[0]).toBe("Wallet");
  act(() => {
    state.publish!("Wallet", 150, 0);
    state.publish!("Euler", 0, 0, false);
    state.publish!("Morpho", 0, 0, true);
    state.publish!("Aave", 0, 75, false);
  });
  expect(order().slice(0, 3)).toEqual(["Aave", "Wallet", "Euler"]);
  expect(order().at(-1)).toBe("Morpho");
  expect(screen.getByRole("heading", { name: "Unconfirmed balances" }).parentElement?.dataset.protocol).toBe("Euler");
  expect(screen.getByRole("heading", { name: "No reported balance" }).parentElement?.dataset.protocol).toBe("Morpho");
  act(() => {
    state.publish!("Euler", 5_000, 0, true);
    state.publish!("Aave", 0, 1, true);
  });
  expect(order().slice(0, 3)).toEqual(["Aave", "Euler", "Wallet"]);
  expect(sections()[0]).toBe(aaveSection);
  expect(sections()[2]).toBe(walletSection);
  act(() => {
    state.publish!("Euler", 0, 0);
    state.publish!("Aave", 0, 0);
  });
  expect(sections()[0]).toBe(walletSection);
});

it("distinguishes known zero, partial and disconnected dashboard totals", async () => {
  const { DashboardMetrics } = await vi.importActual<typeof import("~~/components/dashboard/DashboardMetrics")>(
    "~~/components/dashboard/DashboardMetrics",
  );
  const props = { networkName: "Base", netWorth: 0, totalSupply: 0, totalDebt: 0, expectedSources: 2 };
  const { rerender } = render(<DashboardMetrics {...props} connected={false} />);
  expect(screen.getAllByText("—")).toHaveLength(3);
  expect(screen.getByText(/Connect a wallet/)).toBeTruthy();
  rerender(<DashboardMetrics {...props} />);
  expect(screen.getAllByText("—")).toHaveLength(3);
  expect(screen.getByRole("status").textContent).toContain("Balances unavailable");
  rerender(<DashboardMetrics {...props} totalSupply={100} totalDebt={20} netWorth={80} />);
  expect(screen.getByText("Assets").nextElementSibling?.textContent).toBe("$100.00");
  expect(screen.getByText("Net value").nextElementSibling?.textContent).toBe("$80.00");
  expect(screen.getByRole("status").textContent).toContain("Partial totals");
  rerender(<DashboardMetrics {...props} loadedSources={2} />);
  expect(screen.getAllByText("$0.00")).toHaveLength(3);
});

it("keeps the mobile amount short and lets the user open its exact signed dollar value", async () => {
  const { DashboardMetrics } = await vi.importActual<typeof import("~~/components/dashboard/DashboardMetrics")>(
    "~~/components/dashboard/DashboardMetrics",
  );
  render(<DashboardMetrics netWorth={-9_876.54} totalSupply={123_456_789.12} totalDebt={123_466_665.66} />);
  const summary = screen.getByLabelText("Exact net value, -$9,876.54");
  expect(summary.textContent).toBe("-$9.88K");
  const disclosure = summary.closest("details")!;
  expect(disclosure.open).toBe(false);
  fireEvent.click(summary);
  expect(disclosure.open).toBe(true);
  expect(disclosure.lastElementChild?.textContent).toBe("-$9,876.54");
  expect(disclosure.nextElementSibling?.textContent).toBe("-$9,876.54");
  expect(screen.getByLabelText("Exact assets, $123,456,789.12").textContent).toBe("$123M");
});
