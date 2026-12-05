import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TokenActionModal } from "../TokenActionModal";
import { PositionManager } from "~~/utils/position";
import { getMorphoMarketRisk } from "~~/utils/morpho/positionRisk";

vi.mock("wagmi", () => ({ useAccount: () => ({ address: "0x1", chain: { id: 8453 } }) }));
vi.mock("~~/hooks/useAccount", () => ({ useAccount: () => ({}) }));
vi.mock("~~/hooks/useGasEstimate", () => ({ useGasEstimate: () => undefined }));
vi.mock("~~/utils/analytics", () => ({ track: vi.fn() }));

afterEach(cleanup);

const props = {
  isOpen: true, onClose: vi.fn(), action: "Repay", token: {
    name: "USDC", icon: "/usdc.png", address: "0x1", currentRate: 0, decimals: 6,
  },
  network: "evm", chainId: 8453, apy: 0, apyLabel: "Borrow APY",
  metricLabel: "Debt", before: 84.89, balance: 84_890_000n,
} as const;

it("previews the Morpho loan in oracle units, including repayment when USD prices are missing", () => {
  const market = getMorphoMarketRisk({
    collateralBalance: 2n * 10n ** 18n, collateralDecimals: 18, borrowBalance: 84_890_000n,
    borrowDecimals: 6, lltv: 915_000_000_000_000_000n, collateralValueInLoanUnits: 100_000_000n,
  });
  const position = new PositionManager(0, 0, 9150, market);
  render(<TokenActionModal {...props} position={position} />);
  expect(screen.getAllByText("1.08")).toHaveLength(2);
  expect(screen.getAllByText("84.89%")).toHaveLength(2);
  expect(screen.getByText("USD price unavailable")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "20" } });
  expect(screen.getByText("1.41")).toBeInTheDocument();
  expect(screen.getByText("64.89%")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "100%" }));
  expect(screen.getByText("No debt")).toBeInTheDocument();
  expect(screen.getByText("0.00%")).toBeInTheDocument();
});

it("shows unavailable metrics when opening an action without a risk snapshot", () => {
  render(<TokenActionModal {...props} action="Deposit" />);
  expect(screen.getAllByText("Unavailable")).toHaveLength(4);
  expect(screen.queryByText("No debt")).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1" } });
  expect(screen.getAllByText("Unavailable")).toHaveLength(4);
});
