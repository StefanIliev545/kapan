import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CBBTC = "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

// Everything around the calculation is stubbed; state, prices and the health factor are real.
const { lltvs, data, content } = vi.hoisted(() => ({
  lltvs: { current: {} as Record<string, number> },
  data: {
    current: null as unknown,
  },
  content: { props: {} as Record<string, any> },
}));

vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: "0x1" }) }));
vi.mock("~~/hooks/useDestinationLltvs", () => ({ useDestinationLltvs: () => lltvs.current }));
vi.mock("~~/hooks/useMovePositionData", () => ({ useMovePositionData: () => data.current }));
vi.mock("~~/hooks/scaffold-eth/useCollateralSupport", () => {
  const value = { supportedCollaterals: {}, isLoading: false };
  return { useCollateralSupport: () => value };
});
vi.mock("~~/hooks/useKapanRouterV2", () => {
  const value = { createMoveBuilder: vi.fn(), executeFlowBatchedIfPossible: vi.fn(), canDoAtomicBatch: false, simulateInstructions: vi.fn() };
  return { useKapanRouterV2: () => value };
});
vi.mock("~~/hooks/useTokenPrice", () => {
  const value = { prices: {} };
  return { useTokenPricesByAddress: () => value, priceToRaw: () => 0n };
});
vi.mock("~~/hooks/useFlashLoanSelection", () => {
  const value = { selectedProvider: undefined, setSelectedProvider: vi.fn() };
  return { useFlashLoanSelection: () => value };
});
vi.mock("~~/hooks/useMorphoMarketSupport", () => {
  const value = { supportedCollaterals: {}, marketsByCollateral: {}, isLoading: false };
  return { useMorphoMarketSupport: () => value };
});
vi.mock("~~/hooks/useEulerMarketSupport", () => {
  const value = { supportedCollaterals: {}, vaultsByCollateral: {}, isLoading: false };
  return { useEulerMarketSupport: () => value };
});
vi.mock("~~/hooks/useEulerRefinanceSubAccount", () => {
  const value = { refinanceSubAccount: undefined, isLoading: false };
  return { useEulerRefinanceSubAccount: () => value };
});
vi.mock("~~/hooks/useConditionalOrders", () => ({ useHasActiveConditionalOrders: () => ({ hasActiveOrders: false }) }));
vi.mock("~~/utils/v2/instructionHelpers", () => ({ encodeMorphoContext: vi.fn(), encodeEulerContext: vi.fn() }));
vi.mock("~~/components/modals/common", () => ({
  useMergedCollaterals: ({ collateralsFromHook }: { collateralsFromHook: unknown }) => collateralsFromHook,
  usePreselectedCollateralsEffect: vi.fn(),
  useStableProtocolSelection: vi.fn(),
  useDebtInputFocus: vi.fn(),
}));
vi.mock("~~/components/modals/RefinanceModalContent", () => ({
  RefinanceModalContent: (props: Record<string, any>) => {
    content.props = props;
    return null;
  },
}));

import { RefinanceModalEvm } from "../RefinanceModalEvm";
import { StatsDisplay } from "../refinance/sections/StatsDisplay";

const position = { name: "USDC", tokenAddress: USDC, decimals: 6, balance: 27400000000n, type: "borrow" };

/** Open the dialog, refinance `debt` USDC and move `collateral` cbBTC */
const refinance = (debt: string, collateral: string) => {
  render(
    <RefinanceModalEvm isOpen onClose={vi.fn()} fromProtocol="Morpho Blue" position={position as never} chainId={8453} />,
  );
  act(() => {
    content.props.setSelectedProtocol("Venus");
    content.props.setDebtAmount(debt);
    content.props.setDebtConfirmed(true);
    content.props.setTempAmount(collateral);
  });
  act(() => content.props.onAddCollateral(CBBTC, 1.25));
};

beforeEach(() => {
  lltvs.current = { [CBBTC.toLowerCase()]: 7800 };
  data.current = {
    debtSymbol: "USDC",
    debtMaxRaw: "27400",
    sourceProtocol: { name: "Morpho Blue" },
    collaterals: [{ address: CBBTC, symbol: "cbBTC", icon: "", decimals: 8, rawBalance: 125000000n, balance: 1.25 }],
    isLoadingCollaterals: false,
    tokenToPrices: { [CBBTC]: 4723233000000n, [USDC]: 100000000n },
    destinationProtocols: [{ name: "Venus" }],
    flashLoanProviders: [],
  };
});

describe("RefinanceModalEvm health factor", () => {
  it("describes the new loan when everything moves", () => {
    refinance("27400", "1.25");
    // 1.25 cbBTC at $47,232.33 with Venus' 78% limit, against $27,400
    expect(content.props.refiHF).toBeCloseTo(1.681, 3);
    expect(content.props.hfColor.tone).toBe("text-warning");
  });

  it("goes down when less collateral moves", () => {
    refinance("27400", "1");
    expect(content.props.refiHF).toBeCloseTo(1.345, 3);
    expect(content.props.hfColor.tone).toBe("text-error");
  });

  it("is unknown while the destination's limit isn't available", () => {
    lltvs.current = {};
    refinance("27400", "1.25");
    expect(content.props.refiHF).toBeNull();
  });
});

describe("StatsDisplay", () => {
  const stats = { hfColor: { tone: "", badge: "" }, totalCollateralUsd: 1, ltv: "46.4", debtUsd: 1 };

  it("shows the number, or a dash when it's unknown", () => {
    const { rerender } = render(<StatsDisplay refiHF={1.681} {...stats} />);
    expect(screen.getByText("1.68")).toBeInTheDocument();
    rerender(<StatsDisplay refiHF={null} {...stats} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
