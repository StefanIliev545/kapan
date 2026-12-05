import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RefinanceModalStark } from "../../RefinanceModalStark";
import { RefinanceStats } from "../sections/StatsDisplay";

const fixture = vi.hoisted(() => ({
  supported: [] as string[],
  send: vi.fn(),
  sourceRead: vi.fn(),
  noop: vi.fn(),
}));

vi.mock("~~/utils/analytics", () => ({ track: vi.fn() }));
vi.mock("~~/hooks/useAccount", () => ({ useAccount: () => ({ address: "0xabc" }) }));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "/logos/eth.svg" }));
vi.mock("~~/hooks/useMovePositionData", () => ({
  useMovePositionData: () => ({
    debtSymbol: "USDC", debtIcon: "/logos/usdc.svg", debtMaxRaw: "200", debtMaxLabel: "200",
    sourceProtocol: { name: "Vesu", logo: "/logos/vesu.svg" }, destinationProtocols: [{ name: "Nostra", logo: "/logos/nostra.svg" }],
    flashLoanProviders: [],
  }),
}));
vi.mock("~~/hooks/scaffold-stark/useCollateral", () => ({
  useCollateral: (params: { protocolName: string }) => {
    if (params.protocolName === "Nostra") return { collaterals: fixture.supported.map(address => ({ address })) };
    fixture.sourceRead(params);
    return { collaterals: [{ address: "0x1", symbol: "ETH", decimals: 18, rawBalance: 2n * 10n ** 18n, balance: 2 }], isLoading: false };
  },
}));
vi.mock("~~/hooks/useStarknetMovePosition", () => ({ useVesuPools: () => ({}) }));
vi.mock("~~/hooks/useStarknetMovePositionLegacy", () => ({
  useStarknetMovePositionLegacy: () => ({ sendAsync: fixture.send }),
}));
vi.mock("~~/hooks/useMovePositionState", () => ({
  useMovePositionState: () => ({
    debtAmount: "100", debtConfirmed: true, activeTab: "protocol", selectedProtocol: "Nostra", selectedVersion: "v1",
    expandedCollateral: null, tempAmount: "", addedCollaterals: { "0x1": "1.25" }, collateralIsMaxMap: {},
    resetState: fixture.noop, setIsSubmitting: fixture.noop,
  }),
}));

describe("refinance preview", () => {
  it("shows Starknet selections in token units and requires current destination collateral support", () => {
    fixture.supported = [];
    const modal = <RefinanceModalStark isOpen onClose={fixture.noop} fromProtocol="Vesu"
      position={{ name: "USDC", tokenAddress: "0x2", decimals: 6, type: "borrow", poolId: 55n }} />;
    const view = render(modal);
    expect(fixture.sourceRead).toHaveBeenCalledWith(expect.objectContaining({ userAddress: "0xabc", vesuV1PoolId: 55n }));
    expect(screen.getByText("1.25 ETH")).toBeTruthy();
    expect(screen.getByText("Support unavailable")).toBeTruthy();
    expect(screen.getByText(/Destination LTV and health factor are unavailable/)).toBeTruthy();
    expect(view.container.textContent).not.toMatch(/∞|\$0\.00|0\.0%/);
    const submit = screen.getByRole("button", { name: "Refinance", hidden: true });
    expect(submit.hasAttribute("disabled")).toBe(true);
    fireEvent.click(submit);
    expect(fixture.send).not.toHaveBeenCalled();
    fixture.supported = ["0x0001"];
    view.rerender(<RefinanceModalStark {...modal.props} />);
    expect(submit.hasAttribute("disabled")).toBe(false);
    fixture.supported = ["0x2"];
    view.rerender(<RefinanceModalStark {...modal.props} />);
    expect(submit.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Not supported")).toBeTruthy();
  });

  it("labels the EVM selected-amount ratio separately from destination health and omits partial estimates", () => {
    const view = render(<RefinanceStats stats={{ totalCollateralUsd: 200, debtUsd: 50 }} />);
    expect(screen.getByText("$200.00")).toBeTruthy();
    expect(screen.getByText("$50.00")).toBeTruthy();
    expect(screen.getByText("25.0%")).toBeTruthy();
    expect(screen.getByText(/Destination health factor unavailable/)).toBeTruthy();
    view.rerender(<RefinanceStats stats={{ totalCollateralUsd: null, debtUsd: 50 }} />);
    expect(screen.getAllByText("Unavailable")).toHaveLength(2);
    expect(screen.queryByText("25.0%")).toBeNull();
  });
});
