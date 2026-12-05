import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useEvmTransactionFlow } from "../useEvmTransactionFlow";

const mocks = vi.hoisted(() => ({
  walletChainId: 8453,
  switchChainAsync: vi.fn(),
  execute: vi.fn(),
  simulate: vi.fn(),
  canRevoke: vi.fn(),
  build: vi.fn(),
  close: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ chainId: mocks.walletChainId, address: "0xabc" }),
  useSwitchChain: () => ({ switchChainAsync: mocks.switchChainAsync }),
}));
vi.mock("../useKapanRouterV2", () => ({ useKapanRouterV2: () => ({
  executeFlowBatchedIfPossible: mocks.execute, simulateInstructions: mocks.simulate,
}) }));
vi.mock("../useConditionalOrders", () => ({ useHasActiveConditionalOrders: () => ({ checkCanRevokePermissions: mocks.canRevoke }) }));
vi.mock("../useBatchingPreference", () => ({ useBatchingPreference: () => ({ enabled: true }) }));
vi.mock("~~/utils/scaffold-stark/notification", () => ({ notification: { error: mocks.notify } }));

const config = { chainId: 8453, isOpen: true, successMessage: "Confirmed", buildFlow: mocks.build, onClose: mocks.close };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.walletChainId = 8453;
  mocks.canRevoke.mockResolvedValue(false);
  mocks.build.mockResolvedValue(["instructions"]);
  mocks.execute.mockResolvedValue({ kind: "tx" });
});
afterEach(() => vi.restoreAllMocks());

it("waits for the wallet switch and aborts on rejection", async () => {
  let rejectSwitch!: (error: Error) => void;
  mocks.walletChainId = 1;
  mocks.switchChainAsync.mockImplementation(() => new Promise((_, reject) => { rejectSwitch = reject; }));
  const { result } = renderHook(() => useEvmTransactionFlow(config));
  const pending = result.current.handleConfirm("1");
  expect(mocks.build).not.toHaveBeenCalled();
  expect(mocks.switchChainAsync).toHaveBeenCalledExactlyOnceWith({ chainId: 8453 });
  rejectSwitch(new Error("rejected"));
  await expect(pending).rejects.toThrow("rejected");
  expect(mocks.execute).not.toHaveBeenCalled();
});

it("preserves order permissions and only closes after the execution confirms", async () => {
  let finish!: () => void;
  mocks.execute.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ kind: "batch" }); }));
  const { result } = renderHook(() => useEvmTransactionFlow(config));
  const pending = result.current.handleConfirm("1");
  await vi.waitFor(() => expect(mocks.execute).toHaveBeenCalledWith(["instructions"], true, { revokePermissions: false }));
  expect(mocks.close).not.toHaveBeenCalled();
  await act(async () => { finish(); await pending; });
  expect(mocks.close).toHaveBeenCalledOnce();
});

it("keeps the form open after a revert", async () => {
  mocks.execute.mockRejectedValue(new Error("Transaction reverted."));
  const { result } = renderHook(() => useEvmTransactionFlow(config));
  await expect(result.current.handleConfirm("1")).rejects.toThrow("reverted");
  expect(mocks.close).not.toHaveBeenCalled();
});

it("keeps the form open when the executor returns no confirmed transaction", async () => {
  mocks.execute.mockResolvedValue(undefined);
  const { result } = renderHook(() => useEvmTransactionFlow(config));
  await expect(result.current.handleConfirm("1")).rejects.toThrow("confirmed transaction");
  expect(mocks.close).not.toHaveBeenCalled();
});

it("does not submit a prepared flow after the modal's network changes", async () => {
  let finish!: () => void;
  mocks.build.mockImplementation(() => new Promise(resolve => { finish = () => resolve(["old instructions"]); }));
  const { result, rerender } = renderHook(useEvmTransactionFlow, { initialProps: config });
  const pending = result.current.handleConfirm("1");
  await vi.waitFor(() => expect(mocks.build).toHaveBeenCalled());
  rerender({ ...config, isOpen: false, chainId: 1 });
  finish();
  await expect(pending).rejects.toThrow("changed");
  expect(mocks.execute).not.toHaveBeenCalled();
});
