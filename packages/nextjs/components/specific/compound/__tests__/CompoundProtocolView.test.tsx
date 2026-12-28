// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompoundProtocolView } from "../CompoundProtocolView";
import type { PositionManager } from "~~/utils/position";

interface Metric {
  label: string;
  value: number | null;
}

const mocks = vi.hoisted(() => ({
  lendingPositions: vi.fn(),
  header: vi.fn(),
  borrowRow: vi.fn(),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000001", chainId: 1 }),
}));
vi.mock("~~/hooks/useCompoundLendingPositions", () => ({ useCompoundLendingPositions: mocks.lendingPositions }));
vi.mock("~~/hooks/adapters/useCompoundPositionGroups", () => ({ useCompoundPositionGroups: () => [{}, {}] }));
vi.mock("~~/hooks/useADLOrder", () => ({ useADLContracts: () => ({ isSupported: false }) }));
vi.mock("~~/hooks/useConditionalOrders", () => ({ useActiveADL: () => ({}), formatLtvPercent: String }));
vi.mock("~~/contexts/DashboardTotalsContext", () => ({ useSetProtocolTotals: () => () => undefined }));
vi.mock("~~/components/specific/common", () => ({
  BaseProtocolHeader: ({ metrics }: { metrics: Metric[] }) => {
    mocks.header(metrics);
    return null;
  },
}));
vi.mock("~~/components/common/CollapsibleSection", () => ({
  CollapsibleSection: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("~~/components/positions/MultiPositionLayout", () => ({
  MultiPositionLayout: ({ debtContent }: { debtContent: ReactNode }) => <>{debtContent}</>,
}));
vi.mock("../CompoundMarketsSection", () => ({ CompoundMarketsSection: () => null }));
vi.mock("~~/components/SupplyPosition", () => ({ SupplyPosition: () => null }));
vi.mock("~~/components/BorrowPosition", () => ({
  BorrowPosition: ({ position }: { position: PositionManager }) => {
    mocks.borrowRow(position);
    return null;
  },
}));
vi.mock("~~/components/modals/DepositModal", () => ({ DepositModal: () => null }));
vi.mock("~~/components/modals/BorrowModal", () => ({ BorrowModal: () => null }));
vi.mock("~~/components/modals/DepositAndBorrowModal", () => ({ DepositAndBorrowModal: () => null }));
vi.mock("~~/components/modals/WithdrawModal", () => ({ WithdrawModal: () => null }));
vi.mock("~~/components/modals/CollateralSwapModal", () => ({ CollateralSwapModal: () => null }));
vi.mock("~~/components/modals/TokenSelectModal", () => ({ TokenSelectModal: () => null }));
vi.mock("~~/components/modals/LTVAutomationModal", () => ({ LTVAutomationModal: () => null }));

function market(overrides: Record<string, unknown> = {}) {
  return {
    baseToken: "0x0000000000000000000000000000000000000002",
    baseSymbol: "USDC",
    baseDecimals: 6,
    baseIcon: "/logos/token.svg",
    priceRaw: 100_000_000n,
    supplyBalance: 0n,
    supplyBalanceUsd: 0,
    borrowBalance: 0n,
    borrowBalanceUsd: 0,
    supplyApr: 2.5,
    borrowApr: 3.42,
    collaterals: [],
    totalCollateralUsd: 0,
    utilizationPercent: 0,
    weightedLltvBps: 0n,
    acceptedCollaterals: [],
    ...overrides,
  };
}

/** Render the view for the given markets and return the header metrics keyed by label. */
function headerFor(...markets: ReturnType<typeof market>[]): Record<string, number | null> {
  mocks.lendingPositions.mockReturnValue({ markets, hasLoadedOnce: true, isLoading: false });
  render(<CompoundProtocolView chainId={1} />);
  const metrics = mocks.header.mock.lastCall?.[0] as Metric[];
  return Object.fromEntries(metrics.map(m => [m.label, m.value]));
}

const loan = market({ totalCollateralUsd: 27_252, borrowBalance: 14_600_000_000n, borrowBalanceUsd: 14_600 });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Compound header metrics", () => {
  it("reports the cost of a loan instead of zero yield", () => {
    const header = headerFor(loan);
    expect(header["Balance"]).toBeCloseTo(12_652);
    expect(header["30D Yield"]).toBeCloseTo(-41.04, 2); // -14,600 × 3.42% × 30/365
    expect(header["Net APY"]).toBeCloseTo(-3.947, 3); // -499.32 / 12,652
    expect(header["Positions"]).toBe(1);
  });

  it("counts base-token supply interest and nets it across markets", () => {
    const lent = market({ baseToken: "0x0000000000000000000000000000000000000003", supplyBalance: 10_000_000_000n, supplyBalanceUsd: 10_000 });
    const header = headerFor(loan, lent);
    expect(header["Balance"]).toBeCloseTo(22_652);
    expect(header["30D Yield"]).toBeCloseTo((250 - 499.32) * (30 / 365), 6);
    expect(header["Net APY"]).toBeCloseTo(((250 - 499.32) / 22_652) * 100, 6);
    expect(header["Positions"]).toBe(1);
  });

  it("shows no net APY without a position", () => {
    const header = headerFor(market());
    expect(header["30D Yield"]).toBe(0);
    expect(header["Net APY"]).toBeNull();
  });
});

describe("Compound borrow limits", () => {
  // Two collaterals: $20,000 at 83/88% and $10,000 at 70/75%
  const collateral = (usdValue: number, ltvBps: bigint, lltvBps: bigint, address: string) => ({
    address,
    symbol: address,
    decimals: 18,
    balance: 1n,
    usdValue,
    priceRaw: 0n,
    ltvBps,
    lltvBps,
    icon: "/logos/token.svg",
  });

  function positionFor(borrowBalanceUsd: number): PositionManager {
    headerFor(
      market({
        collaterals: [collateral(20_000, 8300n, 8800n, "0xa"), collateral(10_000, 7000n, 7500n, "0xb")],
        totalCollateralUsd: 30_000,
        weightedLltvBps: 8366n,
        utilizationPercent: (borrowBalanceUsd / 30_000) * 100,
        borrowBalance: 1n,
        borrowBalanceUsd,
      }),
    );
    return mocks.borrowRow.mock.lastCall?.[0] as PositionManager;
  }

  it("stops 100% at the borrow limit, short of liquidation", () => {
    const position = positionFor(10_000);
    expect(position.maxBorrowUsd()).toBeCloseTo(23_598, 0); // 20,000 × 83% + 10,000 × 70%, rounded down to a bps
    const atMax = position.apply("Borrow", position.freeBorrowUsd());
    expect(atMax.healthFactor()).toBeGreaterThan(1.05);
  });

  it("measures health against the liquidation threshold", () => {
    expect(positionFor(15_000).healthFactor()).toBeCloseTo((30_000 * 0.8366) / 15_000, 6);
  });
});
