import { type TokenInfo, useVesuSwitch } from "../useVesuSwitch";
import { act, renderHook, waitFor } from "@testing-library/react";
import { constants } from "starknet";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  fetchQuotes: vi.fn(),
  build: vi.fn(),
  address: "0xaa",
  readOnly: false,
}));
vi.mock("@avnu/avnu-sdk", () => ({
  fetchQuotes: mocks.fetchQuotes,
  fetchBuildExecuteTransaction: mocks.build,
  SEPOLIA_BASE_URL: "https://sepolia.example",
}));
vi.mock("~~/hooks/useAccount", () => ({
  useAccount: () => ({
    address: mocks.address,
    chainId: BigInt(constants.StarknetChainId.SN_MAIN),
    isViewingOtherAddress: mocks.readOnly,
  }),
}));
vi.mock("../useDebouncedEffect", () => ({ DEBOUNCE_DELAYS: { STANDARD: 0 } }));
vi.mock("~~/hooks/useLendingAuthorizations", () => ({
  useLendingAuthorizations: () => ({ isReady: true, routerAddress: "0x589", getAuthorizations: mocks.authorize }),
}));

const token = (address: string): TokenInfo => ({ address, name: "test", icon: "", decimals: 6 });
const args = {
  isOpen: true,
  type: "debt" as const,
  currentCollateral: token("0x1"),
  currentDebt: token("0x2"),
  targetToken: token("0x3"),
  collateralBalance: 10_000_000n,
  debtBalance: 2_000_000n,
  poolKey: "0x10",
  protocolKey: "vesu_v2" as const,
};
const delegation = { contractAddress: "0x10", entrypoint: "modify_delegation", calldata: ["0x589", "0x1"] };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.address = "0xaa";
  mocks.readOnly = false;
  mocks.authorize.mockResolvedValue([delegation]);
  mocks.fetchQuotes.mockImplementation(async request => [
    {
      chainId: constants.StarknetChainId.SN_MAIN,
      quoteId: "quote",
      sellTokenAddress: request.sellTokenAddress,
      buyTokenAddress: request.buyTokenAddress,
      sellAmount: request.sellAmount ?? 3_000_000n,
      buyAmount: request.buyAmount ?? 1_000_000n,
    },
  ]);
  mocks.build.mockResolvedValue({
    chainId: constants.StarknetChainId.SN_MAIN,
    calls: [
      { entrypoint: "swap_exact_token_to", calldata: ["1"] },
      { entrypoint: "multi_route_swap", calldata: ["2"] },
    ],
  });
});

describe("Vesu wallet preparation", () => {
  it.each(["debt", "collateral", "close"] as const)(
    "builds %s only after delegation resolves, with revocation after the raw router call",
    async type => {
      let finish!: (value: (typeof delegation)[]) => void;
      mocks.authorize.mockImplementationOnce(
        () =>
          new Promise(resolve => {
            finish = resolve;
          }),
      );
      const { result } = renderHook(() => useVesuSwitch({ ...args, type }));
      await waitFor(() => expect(mocks.authorize).toHaveBeenCalledOnce());
      expect(result.current.calls).toEqual([]);
      await act(async () => finish([delegation]));
      expect(result.current.calls.map(call => call.entrypoint)).toEqual([
        "modify_delegation",
        "move_debt",
        "modify_delegation",
      ]);
      expect(result.current.calls[1].contractAddress).toBe("0x589");
      expect(result.current.calls[2].calldata.at(-1)).toBe("0x0");
      expect(result.current.canSubmit()).toBe(true);
    },
  );
  it("drops the old plan immediately on a wallet, balance or pool change and ignores a late quote", async () => {
    const { result, rerender } = renderHook(props => useVesuSwitch(props), { initialProps: args });
    await waitFor(() => expect(result.current.calls.length).toBe(3));
    let finish!: (quotes: unknown[]) => void;
    mocks.fetchQuotes.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    mocks.address = "0xbb";
    rerender({ ...args, poolKey: "0x11" });
    expect(result.current.calls).toEqual([]);
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    rerender({ ...args, debtBalance: 100n });
    await waitFor(() => expect(result.current.selectedQuote?.buyAmount).toBe(100n));
    await act(async () => finish([]));
    expect(result.current.selectedQuote?.buyAmount).toBe(100n);
    mocks.readOnly = true;
    rerender({ ...args });
    expect(result.current.canSubmit()).toBe(false);
  });
  it("blocks a failed authorization and allows an explicit retry", async () => {
    mocks.authorize.mockRejectedValueOnce(new Error("Delegation unavailable"));
    const { result } = renderHook(() => useVesuSwitch(args));
    await waitFor(() => expect(result.current.error).toBe("Delegation unavailable"));
    expect(result.current.calls).toEqual([]);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.canSubmit()).toBe(true));
  });
  it("refuses a response for another asset and a build with the wrong entrypoint", async () => {
    mocks.fetchQuotes.mockResolvedValueOnce([
      {
        chainId: constants.StarknetChainId.SN_MAIN,
        sellTokenAddress: "0x9",
        buyTokenAddress: "0x2",
        buyAmount: args.debtBalance,
      },
    ]);
    const { result } = renderHook(() => useVesuSwitch(args));
    await waitFor(() => expect(result.current.error).toMatch(/matching swap quote/));
    mocks.build.mockResolvedValueOnce({
      chainId: constants.StarknetChainId.SN_MAIN,
      calls: [{ entrypoint: "multi_route_swap", calldata: ["1"] }],
    });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toMatch(/unsupported route/));
    expect(mocks.authorize).not.toHaveBeenCalled();
  });
});
