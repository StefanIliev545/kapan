import { useWalletSwapConfig } from "./useWalletSwapConfig";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const wallet = "0x0000000000000000000000000000000000000001",
  router = "0x111111125421cA6dc452d289314280a0f8842A65";
const mk = vi.hoisted(() => ({
  chain: 1,
  allowance: vi.fn(),
  sign: vi.fn(),
  swap: vi.fn(),
  receipt: vi.fn(),
  quote: vi.fn(),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: wallet, chainId: mk.chain }),
  usePublicClient: () => ({ chain: { id: 1 }, readContract: mk.allowance, waitForTransactionReceipt: mk.receipt }),
  useWalletClient: () => ({ data: { writeContract: mk.sign, sendTransaction: mk.swap } }),
}));
vi.mock("~~/hooks/useDirectSwapQuote", () => ({ useDirectSwapQuote: () => ({ data: mk.quote() }) }));
vi.mock("~~/hooks/usePendleConvert", () => ({ usePendleConvert: () => ({}) }));
vi.mock("~~/hooks/use1inchTokens", () => ({ use1inchTokens: () => ({ tokens: [] }) }));
vi.mock("~~/hooks/usePendleTokens", () => ({ usePendleTokens: () => ({ tokens: [] }) }));
vi.mock("~~/hooks/useBatchingPreference", () => ({ useBatchingPreference: () => ({ enabled: false }) }));
vi.mock("~~/contracts/externalContracts", () => ({ tokenNameToLogo: () => "" }));
const fromToken = {
  address: "0x0000000000000000000000000000000000000002",
  symbol: "X",
  decimals: 0,
  balance: 3n,
  balanceFormatted: 3,
  price: 1,
  icon: "",
} as const;
const tx = { to: router, from: wallet, value: "0", data: "0x12345678" };
const config = { chainId: 1, isOpen: true, onClose: vi.fn(), fromToken, walletTokens: [fromToken] };
beforeEach(() => {
  mk.chain = 1;
  mk.allowance.mockResolvedValue(0n);
  mk.sign.mockResolvedValue("0xapprove");
  mk.swap.mockResolvedValue("0xswap");
  mk.receipt.mockResolvedValue({ status: "success" });
  mk.quote.mockReturnValue({ dstAmount: "1000000", tx });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function form() {
  const view = renderHook(useWalletSwapConfig, { initialProps: config });
  act(() => {
    view.result.current.setSelectedTo(view.result.current.toAssets[0]);
    view.result.current.setAmountIn("2");
  });
  return view;
}
it("does not start a wallet swap or allowance when the quote destination, sender, native value, balance or network disagree", async () => {
  const { result, rerender } = form();
  expect(result.current.canSubmit).toBe(true);
  for (const invalid of [{ to: wallet }, { from: router }, { value: "1" }]) {
    mk.quote.mockReturnValue({ dstAmount: "3", tx: { ...tx, ...invalid } });
    rerender(config);
    expect(result.current.canSubmit).toBe(false);
    await result.current.onSubmit();
  }
  mk.quote.mockReturnValue({ dstAmount: "3", tx });
  act(() => result.current.setAmountIn("3.4"));
  expect(result.current.canSubmit).toBe(false);
  act(() => result.current.setAmountIn("4"));
  expect(result.current.canSubmit).toBe(false);
  mk.chain = 10;
  act(() => result.current.setAmountIn("2"));
  expect(result.current.canSubmit).toBe(false);
  expect(mk.allowance).not.toHaveBeenCalled();
  expect(mk.swap).not.toHaveBeenCalled();
});
it("binds the approval to the wallet and chain and stops before submitting stale swap calldata", async () => {
  let confirmed!: (receipt: { status: string }) => void;
  mk.receipt.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        confirmed = resolve;
      }),
  );
  const { result } = form();
  let pending!: ReturnType<typeof result.current.onSubmit>;
  act(() => {
    pending = result.current.onSubmit();
  });
  await waitFor(() => expect(mk.receipt).toHaveBeenCalled());
  expect(mk.sign).toHaveBeenCalledWith(
    expect.objectContaining({ account: wallet, chain: { id: 1 }, args: [router, 2n] }),
  );
  act(() => result.current.setAmountIn("1"));
  await act(async () => {
    confirmed({ status: "success" });
    await pending;
  });
  expect(mk.swap).not.toHaveBeenCalled();
  expect(config.onClose).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.onSubmit();
  });
  expect(mk.swap).toHaveBeenCalledWith({ account: wallet, chain: { id: 1 }, to: router, data: tx.data, value: 0n });
});

it("sends the exact native value without granting an ERC-20 allowance", async () => {
  const nativeToken = { ...fromToken, address: "0x0000000000000000000000000000000000000000" as const };
  const { result } = renderHook(useWalletSwapConfig, {
    initialProps: { ...config, fromToken: nativeToken, walletTokens: [nativeToken] },
  });
  mk.quote.mockReturnValue({ dstAmount: "9", tx: { ...tx, value: "2" } });
  act(() => {
    result.current.setSelectedTo(result.current.toAssets[0]);
    result.current.setAmountIn("2");
  });
  expect(result.current.canSubmit).toBe(true);
  await act(async () => {
    await result.current.onSubmit();
  });
  expect(mk.allowance).not.toHaveBeenCalled();
  expect(mk.sign).not.toHaveBeenCalled();
  expect(mk.swap).toHaveBeenCalledWith(expect.objectContaining({ to: router, value: 2n }));
});
