import type { PropsWithChildren } from "react";
import { TokenSelectModalStark } from "../TokenSelectModalStark";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createVesuContextV2 } from "~~/utils/vesu";

const mocks = vi.hoisted(() => ({ borrow: vi.fn(), deposit: vi.fn() }));
vi.mock("../BorrowModalStark", () => ({
  BorrowModalStark: (props: unknown) => {
    mocks.borrow(props);
    return null;
  },
}));
vi.mock("../DepositModalStark", () => ({
  DepositModalStark: (props: unknown) => {
    mocks.deposit(props);
    return null;
  },
}));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "" }));
vi.mock("~~/hooks/useWalletTokenBalances", () => ({ useWalletTokenBalances: () => ({ balances: {} }) }));
vi.mock("../../common/TokenListItem", () => ({
  TokenListContainer: ({ children }: PropsWithChildren) => <>{children}</>,
  TokenSelectModalShell: ({ children }: PropsWithChildren) => <>{children}</>,
  TokenListItem: ({ rate, onClick }: { rate: number; onClick: () => void }) => (
    <button onClick={onClick}>{rate}%</button>
  ),
}));

const asset = {
  address: 1n,
  symbol: 0x55534443n,
  decimals: 6,
  rate_accumulator: 0n,
  utilization: 0n,
  fee_rate: 0n,
  total_nominal_debt: 0n,
  last_rate_accumulator: 0n,
  reserve: 0n,
  scale: 0n,
};
describe("Starknet picker units and position context", () => {
  it.each(["borrow", "deposit"] as const)(
    "preserves the original Vesu V2 context and six-decimal asset for %s",
    action => {
      const context = { ...createVesuContextV2("0x10", "0x2"), isVtoken: false };
      render(
        <TokenSelectModalStark
          isOpen
          onClose={vi.fn()}
          protocolName="vesu_v2"
          action={action}
          vesuContext={context}
          tokens={[{ ...asset, price: { value: 2n * 10n ** 18n, is_valid: true }, borrowAPR: 0.06, supplyAPY: 0.04 }]}
        />,
      );
      const rate = action === "borrow" ? 6 : 4;
      fireEvent.click(screen.getByRole("button", { name: `${rate}%` }));
      expect(action === "borrow" ? mocks.borrow : mocks.deposit).toHaveBeenLastCalledWith(
        expect.objectContaining({
          token: expect.objectContaining({ decimals: 6, usdPrice: 2, currentRate: rate }),
          vesuContext: context,
        }),
      );
    },
  );
  it("uses eight-decimal USD prices and already-percent rates from Nostra positions", () => {
    render(
      <TokenSelectModalStark
        isOpen
        onClose={vi.fn()}
        protocolName="Nostra"
        tokens={[{ ...asset, price: { value: 2n * 10n ** 8n, is_valid: true }, borrowAPR: 6, supplyAPY: 4 }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "6%" }));
    expect(mocks.borrow).toHaveBeenLastCalledWith(
      expect.objectContaining({ token: expect.objectContaining({ decimals: 6, usdPrice: 2, currentRate: 6 }) }),
    );
  });
});
