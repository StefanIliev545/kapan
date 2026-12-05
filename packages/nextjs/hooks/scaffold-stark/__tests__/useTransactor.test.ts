import { renderHook } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useSmartTransactor } from "../useSmartTransactor";
import { useTransactor } from "../useTransactor";

const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  execute: vi.fn(),
  pay: vi.fn(),
  wait: vi.fn(),
  chainId: vi.fn(),
  selected: vi.fn(),
  notification: {
    loading: vi.fn(() => "notice"),
    remove: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));
vi.mock("~~/hooks/useAccount", () => ({ useAccount: mocks.account }));
vi.mock("../useTargetNetwork", () => ({ useTargetNetwork: () => ({ targetNetwork: { id: 1n, network: "test" } }) }));
vi.mock("~~/services/web3/provider", () => ({ default: () => ({ waitForTransaction: mocks.wait }) }));
vi.mock("~~/utils/scaffold-stark", () => ({ notification: mocks.notification, getBlockExplorerTxLink: () => "explorer-link" }));
vi.mock("~~/contexts/SelectedGasTokenContext", () => ({ useSelectedGasToken: mocks.selected }));
vi.mock("@starknet-react/core", () => ({
  usePaymasterGasTokens: () => ({ data: [{ token_address: "0xabc" }] }),
  usePaymasterSendTransaction: () => ({ sendAsync: mocks.pay }),
}));

const calls = [{ contractAddress: "0x1", calldata: [], entrypoint: "transfer" }];
const completed = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.account.mockReturnValue({ account: { execute: mocks.execute, getChainId: mocks.chainId } });
  mocks.chainId.mockResolvedValue("0x1");
  mocks.selected.mockReturnValue({ selectedToken: { address: "0xabc", symbol: "ETH" } });
  mocks.wait.mockResolvedValue({ isReverted: () => false, isSuccess: () => true });
  mocks.execute.mockResolvedValue({ transaction_hash: "0x1" });
  mocks.pay.mockResolvedValue({ transaction_hash: "0x2" });
  window.addEventListener("txCompleted", completed);
});
afterEach(() => window.removeEventListener("txCompleted", completed));

describe.each([
  { name: "wallet", hook: useTransactor, sender: mocks.execute, hash: "0x1" },
  { name: "paymaster", hook: useSmartTransactor, sender: mocks.pay, hash: "0x2" },
])("$name", ({ hook, sender, hash }) => {
  it("submits prepared calls once and announces a successful receipt", async () => {
    const { result } = renderHook(() => hook());
    await expect(result.current(calls)).resolves.toBe(hash);
    expect(sender).toHaveBeenCalledExactlyOnceWith(calls);
    expect(mocks.wait).toHaveBeenCalledWith(hash);
    expect(completed).toHaveBeenCalledOnce();
    expect(mocks.notification.success).toHaveBeenCalledOnce();
  });

  it("checks a previously submitted hash without sending the calls again", async () => {
    const { result } = renderHook(() => hook());
    await expect(result.current(async () => ({ transaction_hash: "0x3" }))).resolves.toBe("0x3");
    expect(sender).not.toHaveBeenCalled();
    expect(mocks.wait).toHaveBeenCalledWith("0x3");
  });

  it("preserves the explorer link and withholds success when the RPC times out", async () => {
    mocks.wait.mockRejectedValue(new Error("RPC timeout"));
    const { result } = renderHook(() => hook());
    await expect(result.current(calls)).rejects.toThrow("Confirmation is unavailable");
    expect(mocks.notification.warning).toHaveBeenCalledWith(expect.objectContaining({
      props: expect.objectContaining({ step: "unconfirmed", txHash: hash, blockExplorerLink: "explorer-link" }),
    }));
    expect(mocks.notification.success).not.toHaveBeenCalled();
    expect(completed).not.toHaveBeenCalled();
  });

  it("reports on-chain reverts", async () => {
    mocks.wait.mockResolvedValue({ isReverted: () => true, revert_reason: "Insufficient balance" });
    const { result } = renderHook(() => hook());
    await expect(result.current(calls)).rejects.toThrow("Insufficient balance");
    expect(mocks.notification.error).toHaveBeenCalledOnce();
    expect(completed).not.toHaveBeenCalled();
  });

  it("stops before submission on a disconnected or mismatched wallet", async () => {
    mocks.account.mockReturnValueOnce({ account: null });
    const { result, rerender } = renderHook(() => hook());
    await expect(result.current(calls)).rejects.toThrow("Connect a Starknet wallet");
    mocks.chainId.mockResolvedValue("0x2");
    rerender();
    await expect(result.current(calls)).rejects.toThrow("Switch your wallet");
    expect(sender).not.toHaveBeenCalled();
  });
});

it("uses the wallet for STRK fees", async () => {
  mocks.selected.mockReturnValue({ selectedToken: { address: "0xabc", symbol: "STRK" } });
  const { result } = renderHook(() => useSmartTransactor());
  await expect(result.current(calls)).resolves.toBe("0x1");
  expect(mocks.pay).not.toHaveBeenCalled();
});
