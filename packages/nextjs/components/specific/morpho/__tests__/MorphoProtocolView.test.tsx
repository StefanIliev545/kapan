// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { BaseProtocolHeaderProps } from "~~/components/specific/common/BaseProtocolHeader";
import { MorphoProtocolView } from "../MorphoProtocolView";

const mocks = vi.hoisted(() => ({
  lendingPositions: vi.fn(),
  headerMetrics: vi.fn(),
  hasSnapshot: false,
  refetchApiPositions: vi.fn(),
  refetchMarkets: vi.fn(),
  refetchBrowseMarkets: vi.fn(),
  refetchOnChainPositions: vi.fn(),
  setProtocolTotals: vi.fn(),
  findYield: vi.fn(),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({
    address: "0x0000000000000000000000000000000000000001",
    chainId: 8453,
  }),
}));
vi.mock("~~/hooks/useMorphoLendingPositions", () => ({
  useMorphoLendingPositions: mocks.lendingPositions,
  useMorphoMarkets: () => ({
    marketPairs: [],
    markets: [],
    isLoading: false,
    refetch: mocks.refetchBrowseMarkets,
  }),
}));
vi.mock("~~/hooks/useMorphoPositionsRefresh", () => ({
  useMorphoPositionsRefresh: () => ({
    rows: [],
    hasSnapshot: mocks.hasSnapshot,
    isFetching: false,
    isLoading: false,
    refetch: mocks.refetchOnChainPositions,
  }),
}));
vi.mock("~~/hooks/useExternalYields", () => ({
  useExternalYields: () => ({ findYield: mocks.findYield }),
  hasExternalYield: (symbol: string) => symbol?.startsWith("PT-") ?? false,
}));
vi.mock("~~/hooks/common", () => ({ useTxCompletedListenerDelayed: () => undefined }));
vi.mock("~~/utils/forkChain", () => ({ getEffectiveChainId: (chainId: number) => chainId }));
vi.mock("~~/contexts/DashboardTotalsContext", () => ({
  useSetProtocolTotals: () => mocks.setProtocolTotals,
}));
vi.mock("~~/components/specific/common", () => ({
  BaseProtocolHeader: ({ onToggleCollapsed, metrics }: BaseProtocolHeaderProps) => {
    mocks.headerMetrics(metrics);
    return <button type="button" onClick={onToggleCollapsed}>Toggle Morpho</button>;
  },
}));
vi.mock("~~/components/common/CollapsibleSection", () => ({
  CollapsibleSection: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div>{children}</div> : null,
}));
vi.mock("~~/components/specific/morpho/MorphoPositionsSection", () => ({
  MorphoPositionsSection: ({
    rows,
    hasLoadedOnce,
  }: {
    rows: Array<{
      key: string;
    }>;
    hasLoadedOnce: boolean;
  }) => {
    if (!hasLoadedOnce) {
      return <p role="status">Loading variable-rate positions</p>;
    }

    return (
      <section aria-label="Variable-rate positions">
        {rows.length ? rows.map(row => <p key={row.key}>{row.key}</p>) : <p>No variable-rate positions</p>}
      </section>
    );
  },
}));
vi.mock("~~/components/specific/morpho/MorphoMarketsSection", () => ({ MorphoMarketsSection: () => null }));
function lendingResult(overrides: Record<string, unknown> = {}) {
  return {
    markets: [],
    rows: [],
    isLoadingPositions: false,
    hasLoadedOnce: false,
    isUpdating: false,
    positionsError: new Error("Failed to fetch positions"),
    refetchPositions: mocks.refetchApiPositions,
    refetchMarkets: mocks.refetchMarkets,
    ...overrides,
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasSnapshot = false;
  mocks.lendingPositions.mockReturnValue(lendingResult());
});

afterEach(cleanup);
describe("Morpho variable-position loading failures", () => {
  it("keeps priced legs in dashboard totals while withholding a partial protocol valuation", () => {
    const row = {
      key: "wstETH/USDC", collateralSymbol: "wstETH", collateralBalance: 1n, collateralBalanceUsd: 0,
      hasCollateral: true, hasDebt: true, supplyBalance: 0n, borrowBalance: 10n, borrowBalanceUsd: 10, borrowApy: 4,
      market: { collateralAsset: { priceUsd: null }, loanAsset: { priceUsd: 1 } },
    };
    mocks.lendingPositions.mockReturnValue(lendingResult({ hasLoadedOnce: true, positionsError: null, rows: [row] }));
    render(<MorphoProtocolView chainId={8453} />);
    expect(mocks.setProtocolTotals).toHaveBeenLastCalledWith("Morpho", 0, 10, false);
    expect(mocks.headerMetrics).toHaveBeenLastCalledWith([
      expect.objectContaining({ label: "Net value", value: null }),
      expect.objectContaining({ label: "Est. net yield (30d)", value: null }),
      expect.objectContaining({ label: "Net annual rate", value: null }),
      expect.objectContaining({ label: "Positions", value: 1 }),
    ]);
  });
  it("preserves the balance and distinguishes a missing collateral yield from zero", () => {
    const row = {
      key: "PT-USDai/USDC", collateralSymbol: "PT-USDai", collateralBalance: 1n, collateralBalanceUsd: 200,
      hasCollateral: true, hasDebt: true, supplyBalance: 0n, supplyBalanceUsd: 0, borrowBalance: 100n,
      borrowBalanceUsd: 100, borrowApy: 5, market: { collateralAsset: { priceUsd: 200 }, loanAsset: { priceUsd: 1 } },
    };
    const loaded = () => lendingResult({ hasLoadedOnce: true, positionsError: null, rows: [row] });
    mocks.lendingPositions.mockReturnValue(loaded());
    const { rerender } = render(<MorphoProtocolView chainId={8453} />);
    const values = () => (mocks.headerMetrics.mock.lastCall?.[0] as BaseProtocolHeaderProps["metrics"]).map(metric => metric.value);
    expect(values()).toEqual([100, null, null, 1]);

    mocks.findYield.mockReturnValueOnce({ apy: 0, fixedApy: 0, source: "other" });
    mocks.lendingPositions.mockReturnValue(loaded());
    rerender(<MorphoProtocolView chainId={8453} />);
    expect(values()).toEqual([100, -5 * (30 / 365), -5, 1]);
  });
  it("counts supplied loan tokens and clears a closed market when the gateway confirms zero", () => {
    mocks.lendingPositions.mockReturnValue(lendingResult({ hasLoadedOnce: true, positionsError: null, rows: [{
      key: "USDC loan", market: { loanAsset: { priceUsd: 1 } }, collateralSymbol: "?",
      collateralBalance: 0n, collateralBalanceUsd: 0, supplyBalance: 4000000n, supplyBalanceUsd: 4, supplyApy: 5,
      hasDebt: false, borrowBalance: 0n,
    }] }));
    const { rerender } = render(<MorphoProtocolView chainId={8453} />);
    expect(mocks.setProtocolTotals).toHaveBeenLastCalledWith("Morpho", 4, 0, true);
    mocks.hasSnapshot = true;
    rerender(<MorphoProtocolView chainId={8453} />);
    expect(mocks.setProtocolTotals).toHaveBeenLastCalledWith("Morpho", 0, 0, true);
  });
  it("shows an alert while collapsed and retries the API rather than the fast on-chain refresh", () => {
    render(<MorphoProtocolView chainId={8453} />);
    expect(screen.getByRole("alert").textContent).toContain("Variable-rate positions could not be loaded.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetchApiPositions).toHaveBeenCalledOnce();
    expect(mocks.refetchOnChainPositions).not.toHaveBeenCalled();
  });
  it("does not show an empty account after a failed fetch, even when expanded", () => {
    render(<MorphoProtocolView chainId={8453} />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle Morpho" }));
    expect(screen.queryByRole("region", { name: "Variable-rate positions" })).toBeNull();
    expect(screen.queryByText("No variable-rate positions")).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
  it("keeps previously loaded rows visible when a refresh fails", () => {
    mocks.lendingPositions.mockReturnValue(
      lendingResult({
        hasLoadedOnce: true,
        rows: [
          {
            key: "Existing cbBTC position",
            market: { collateralAsset: { address: "0x0000000000000000000000000000000000000002" } },
            collateralSymbol: "cbBTC",
            collateralBalanceUsd: 200,
            hasDebt: true,
            borrowBalanceUsd: 100,
            borrowApy: 0.05,
          },
        ],
      }),
    );
    render(<MorphoProtocolView chainId={8453} />);
    expect(screen.getByRole("region", { name: "Variable-rate positions" })).toBeTruthy();
    expect(screen.getByText("Existing cbBTC position")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Showing the last available data.");
  });
  it("keeps a retry pending until the current positions query has returned data", () => {
    const { rerender } = render(<MorphoProtocolView chainId={8453} />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle Morpho" }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    mocks.lendingPositions.mockReturnValue(
      lendingResult({
        positionsError: null,
        hasLoadedOnce: false,
        isLoadingPositions: true,
        isUpdating: true,
      }),
    );
    rerender(<MorphoProtocolView chainId={8453} />);
    expect(screen.getByRole("status").textContent).toContain("Loading variable-rate positions");
    expect(screen.queryByText("No variable-rate positions")).toBeNull();

    // A paused retry can stop actively fetching before any result exists.
    mocks.lendingPositions.mockReturnValue(
      lendingResult({
        positionsError: null,
        hasLoadedOnce: false,
        isLoadingPositions: false,
        isUpdating: false,
      }),
    );
    rerender(<MorphoProtocolView chainId={8453} />);
    expect(screen.getByRole("status").textContent).toContain("Loading variable-rate positions");
    expect(screen.queryByText("No variable-rate positions")).toBeNull();

    mocks.lendingPositions.mockReturnValue(
      lendingResult({
        positionsError: null,
        hasLoadedOnce: true,
      }),
    );
    rerender(<MorphoProtocolView chainId={8453} />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle Morpho" }));
    expect(screen.getByText("No variable-rate positions")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("still renders a successful empty result without a failure alert", () => {
    mocks.lendingPositions.mockReturnValue(
      lendingResult({
        hasLoadedOnce: true,
        positionsError: null,
      }),
    );
    render(<MorphoProtocolView chainId={8453} />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle Morpho" }));
    expect(screen.getByText("No variable-rate positions")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

it("retries both market queries after a market retrieval error", () => {
  mocks.lendingPositions.mockReturnValue(lendingResult({
    positionsError: null,
    marketsError: new Error("Markets unavailable"),
  }));
  render(<MorphoProtocolView chainId={8453} />);
  expect(screen.getByRole("alert").textContent).toContain("Morpho markets could not be loaded");
  fireEvent.click(screen.getByRole("button", { name: "Retry markets" }));
  expect(mocks.refetchMarkets).toHaveBeenCalledOnce();
  expect(mocks.refetchBrowseMarkets).toHaveBeenCalledOnce();
});
