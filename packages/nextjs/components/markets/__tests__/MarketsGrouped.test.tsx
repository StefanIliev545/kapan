import { MarketsGrouped } from "../MarketsGrouped";
import { DEFAULT_FILTERS, type Market } from "../marketDirectory";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ directory: vi.fn(), track: vi.fn() }));
vi.mock("../useMarketDirectory", () => ({ useMarketDirectory: mocks.directory }));
vi.mock("@vercel/analytics", () => ({ track: mocks.track }));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "/logos/usdc.svg" }));
vi.mock("../../common/PharosGradeBadge", () => ({ PharosGradeBadge: () => null }));
vi.mock("../../common/TokenSymbolDisplay", () => ({ TokenSymbolDisplay: ({ symbol }: { symbol: string }) => symbol }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const noMatches = { ...DEFAULT_FILTERS, q: "missing" };

describe("market explorer results", () => {
  it("mounts rows on expansion and ranks only the requested page", async () => {
    const markets: Market[] = Array.from({ length: 30 }, (_, i) => ({
      id: String(i),
      symbol: "USDC",
      protocol: "morpho",
      network: "base",
      collateral: `asset-${i}`,
      supply: i,
      borrow: i + 1,
    }));
    mocks.directory.mockReturnValue({ markets, error: false, loading: false });
    render(<MarketsGrouped filters={DEFAULT_FILTERS} reset={vi.fn()} />);
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByText("USDC"));
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(26);
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("asset-29 collateral");
    fireEvent.click(within(table).getByRole("button", { name: /Borrow APY/ }));
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("asset-0 collateral");
    fireEvent.click(screen.getByRole("button", { name: /Show more markets/ }));
    expect(within(table).getAllByRole("row")).toHaveLength(31);
    expect(mocks.track).toHaveBeenCalledWith("Market explored", { network: "all" });
  });
  it("distinguishes loading from an empty search and keeps the reset action available after an outage", () => {
    const reset = vi.fn();
    mocks.directory.mockReturnValue({ markets: [], error: false, loading: true });
    const view = render(<MarketsGrouped filters={noMatches} reset={reset} />);
    expect(screen.getByText("Loading rates…")).toBeInTheDocument();
    expect(screen.queryByText(/No markets/)).toBeNull();
    mocks.directory.mockReturnValue({ markets: [], error: true, loading: false });
    view.rerender(<MarketsGrouped filters={noMatches} reset={reset} />);
    expect(screen.getByText(/Some rate sources/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
