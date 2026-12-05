import { PercentInput } from "../TokenActionModal";
import { useDepositModalConfig } from "./useDepositModalConfig";
import { useRepayModal } from "./useRepayModal";
import { useWithdrawModalConfig } from "./useWithdrawModalConfig";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const balance = vi.hoisted(() => ({ decimals: undefined as number | undefined, balance: 40n }));
vi.mock("~~/hooks/useTokenBalance", () => ({ useTokenBalance: () => balance }));
const token = Object.freeze({
  address: "0x0000000000000000000000000000000000000002",
  name: "Whole",
  icon: "",
  currentRate: 0,
});
it("resolves zero-decimal metadata on arrival without freezing the initial fallback into a caller's token", () => {
  const { result, rerender } = renderHook(() => useDepositModalConfig({ token, network: "evm", chainId: 1 }));
  expect(result.current.normalizedToken.decimals).toBeUndefined();
  balance.decimals = 0;
  rerender();
  expect(result.current.normalizedToken.decimals).toBe(0);
  expect(result.current.decimals).toBe(0);
});
it("shows whole-unit debt and supply and sends a partial repay when a wallet holds less than the debt", () => {
  const { result } = renderHook(() => ({
    repay: useRepayModal({ token, debtBalance: 100n, walletBalance: 40n, decimals: 0 }),
    withdraw: useWithdrawModalConfig({ token: { ...token, decimals: 0 }, supplyBalance: 100n }),
  }));
  expect(result.current.repay.before).toBe(100);
  expect(result.current.withdraw.before).toBe(100);
  const onChange = vi.fn();
  render(
    <PercentInput
      balance={40n}
      decimals={0}
      percentBase={100n}
      max={result.current.repay.maxInput}
      onChange={onChange}
    />,
  );
  fireEvent.click(screen.getByText("100%"));
  expect(onChange).toHaveBeenLastCalledWith("40", false);
  expect(screen.getByRole("spinbutton")).toHaveValue(40);
});
