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

function currentPublisher() {
  if (!state.publish) throw new Error("The protocol fixture has not mounted in the current portfolio.");
  return state.publish;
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
  const oldPublisher = currentPublisher();
  state.evmAddress = undefined;
  state.renderedSupply = [];
  rerender(dashboard());
  act(() => oldPublisher("Protocol", 999, 9));
  expectTotals(0, 0);
  expect(state.renderedSupply.every(value => value === 0)).toBe(true);
});

it("account switches start empty and ignore late publications from the old scope", () => {
  const { rerender } = render(dashboard());
  const oldPublisher = currentPublisher();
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
  const oldPublisher = currentPublisher();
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
  const picker = screen.getByRole("combobox", { name: "Portfolio network" }) as HTMLSelectElement;
  expect(picker.value).toBe("base");
  fireEvent.change(picker, { target: { value: "arbitrum" } });

  expect(state.switchChain).toHaveBeenCalledWith({ chainId: 42161 });
  expect(picker.value).toBe("arbitrum");
  expect(new URLSearchParams(window.location.search).get("network")).toBe("arbitrum");

  state.evmChainId = 42161;
  rerender(dashboard());
  expect(picker.value).toBe("arbitrum");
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
  const publish = currentPublisher();
  expect(order()[0]).toBe("Wallet");
  act(() => {
    publish("Wallet", 150, 0);
    publish("Euler", 0, 0, false);
    publish("Morpho", 0, 0, true);
    publish("Aave", 0, 75, false);
  });
  expect(order().slice(0, 3)).toEqual(["Aave", "Wallet", "Euler"]);
  expect(order().at(-1)).toBe("Morpho");
  const unconfirmed = screen.getByRole("button", { name: /Unconfirmed balances/ });
  const empty = screen.getByRole("button", { name: /No reported balance/ });
  const morpho = document.getElementById("portfolio-source-Morpho")!;
  expect(unconfirmed.getAttribute("aria-controls")?.split(" ")).toContain("portfolio-source-Euler");
  expect(empty.getAttribute("aria-expanded")).toBe("false");
  expect(morpho.hidden).toBe(true);
  fireEvent.click(empty);
  expect(empty.getAttribute("aria-expanded")).toBe("true");
  expect(morpho.hidden).toBe(false);
  act(() => {
    publish("Euler", 5_000, 0, true);
    publish("Aave", 0, 1, true);
  });
  expect(order().slice(0, 3)).toEqual(["Aave", "Euler", "Wallet"]);
  expect(sections()[0]).toBe(aaveSection);
  expect(sections()[2]).toBe(walletSection);
  // A loan remains visible even if it was discovered while its source was collapsed.
  act(() => publish("Morpho", 1_000, 900));
  expect(order().slice(0, 3)).toEqual(["Morpho", "Aave", "Euler"]);
  expect(document.getElementById("portfolio-source-Morpho")).toBe(morpho);
  expect(morpho.hidden).toBe(false);
  act(() => {
    publish("Morpho", 0, 0);
    publish("Euler", 0, 0);
    publish("Aave", 0, 0);
  });
  expect(sections()[0]).toBe(walletSection);
});

it("shows a disconnected network prompt and links only to supported explorer filters", async () => {
  const { DashboardMetrics } = await vi.importActual<typeof import("~~/components/dashboard/DashboardMetrics")>(
    "~~/components/dashboard/DashboardMetrics",
  );
  const props = { netWorth: 0, totalSupply: 0, totalDebt: 0, connected: false };
  const { rerender } = render(<DashboardMetrics {...props} networkName="Ethereum" />);
  expect(screen.getByText(/Connect a wallet.*Ethereum/)).toBeTruthy();
  expect(screen.queryByText("Net value")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("link", { name: "Browse markets" }).getAttribute("href")).toBe("/markets?network=ethereum");
  rerender(<DashboardMetrics {...props} networkName="Plasma" />);
  expect(screen.getByRole("link", { name: "Browse markets" }).getAttribute("href")).toBe("/markets");
});

it("keeps source coverage visible for unavailable, partial and completed totals", async () => {
  const { DashboardMetrics } = await vi.importActual<typeof import("~~/components/dashboard/DashboardMetrics")>(
    "~~/components/dashboard/DashboardMetrics",
  );
  const props = { networkName: "Base", netWorth: 0, totalSupply: 0, totalDebt: 0, expectedSources: 2 };
  const { rerender } = render(<DashboardMetrics {...props} />);
  expect(screen.getAllByText("—")).toHaveLength(3);
  expect(screen.getByRole("status").textContent).toContain("Balances unavailable");
  rerender(<DashboardMetrics {...props} totalSupply={100} totalDebt={20} netWorth={80} />);
  expect(screen.getByText("Assets").nextElementSibling?.textContent).toBe("$100.00");
  expect(screen.getByText("Net value").nextElementSibling?.textContent).toBe("$80.00");
  expect(screen.getByRole("status").textContent).toContain("Partial totals");
  expect(screen.getByRole("status").textContent).toContain("0 of 2 sources complete");
  rerender(<DashboardMetrics {...props} loadedSources={2} />);
  expect(screen.getAllByText("$0.00")).toHaveLength(3);
  expect(screen.getByRole("status").textContent).toContain("2 of 2 sources complete");
  const breakdown = screen.getByRole("button", { name: "Balance breakdown", expanded: false });
  const panel = document.getElementById(breakdown.getAttribute("aria-controls")!)!;
  expect(panel.classList.contains("hidden")).toBe(true);
  expect(panel.contains(screen.getByText("Assets"))).toBe(true);
  expect(panel.contains(screen.getByText("Debt"))).toBe(true);
  expect(panel.contains(screen.getByRole("status"))).toBe(false);
  expect(screen.queryByText(/Net value is assets minus debt/)).toBeNull();
  fireEvent.click(breakdown);
  expect(breakdown.getAttribute("aria-expanded")).toBe("true");
  expect(panel.classList.contains("hidden")).toBe(false);
  expect(screen.getByText(/Net value is assets minus debt/)).toBeTruthy();
  fireEvent.click(breakdown);
  expect(breakdown.getAttribute("aria-expanded")).toBe("false");
});

it("shows a four-digit net value exactly on mobile and discloses very large signed amounts", async () => {
  const { DashboardMetrics } = await vi.importActual<typeof import("~~/components/dashboard/DashboardMetrics")>(
    "~~/components/dashboard/DashboardMetrics",
  );
  const { rerender } = render(<DashboardMetrics netWorth={-9_876.54} totalSupply={0} totalDebt={9_876.54} />);
  expect(screen.getByText("Net value").nextElementSibling?.textContent).toBe("-$9,876.54");
  rerender(<DashboardMetrics netWorth={-98_765_432.10} totalSupply={123_456_789.12} totalDebt={222_222_221.22} />);
  const summary = screen.getByLabelText("Exact net value, -$98,765,432.10");
  expect(summary.textContent).toBe("-$98.8M");
  const disclosure = summary.closest("details")!;
  expect(disclosure.open).toBe(false);
  fireEvent.click(summary);
  expect(disclosure.open).toBe(true);
  expect(disclosure.lastElementChild?.textContent).toBe("-$98,765,432.10");
  expect(disclosure.nextElementSibling?.textContent).toBe("-$98,765,432.10");
  expect(screen.getByLabelText("Exact assets, $123,456,789.12").textContent).toBe("$123M");
});
