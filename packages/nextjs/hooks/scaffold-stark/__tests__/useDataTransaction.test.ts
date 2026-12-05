import { useDataTransaction } from "../useDataTransaction";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getBlockWithReceipts: vi.fn(),
  getBlock: vi.fn(),
  prices: vi.fn(),
}));
vi.mock("../useTargetNetwork", () => ({
  useTargetNetwork: () => ({ targetNetwork: { rpcUrls: { public: { http: ["https://rpc.example"] } } } }),
}));
vi.mock("starknet", () => ({
  RpcProvider: vi.fn(() => ({ getBlockWithReceipts: mocks.getBlockWithReceipts, getBlock: mocks.getBlock })),
}));
vi.mock("~~/hooks/useTokenPrice", () => ({ fetchTokenPrices: mocks.prices }));

const block = {
  block_hash: "0xabc",
  sequencer_address: "0xfff",
  timestamp: 100,
  starknet_version: "0.13.4",
  status: "ACCEPTED_ON_L2",
  parent_hash: "0xaaa",
  l1_gas_price: { price_in_wei: "10", price_in_fri: "20" },
  transactions: [
    { receipt: { transaction_hash: "0x1", actual_fee: { amount: "1000000000000000000", unit: "FRI" } } },
    { receipt: { transaction_hash: "0x2", actual_fee: { amount: "1000000000000000000", unit: "WEI" } } },
  ],
};

describe("useDataTransaction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getBlockWithReceipts.mockResolvedValue(block);
    mocks.getBlock.mockResolvedValue({ timestamp: 90 });
    mocks.prices.mockResolvedValue({ eth: 2000, strk: 2 });
  });

  it("loads a block, its canonical hash and average fee using each receipt's currency", async () => {
    const { result } = renderHook(() => useDataTransaction(10));
    expect(result.current.blockData).toBeNull();
    await waitFor(() =>
      expect(result.current.blockData).toEqual({
        blockNumber: 10,
        blockVersion: block.starknet_version,
        blockStatus: block.status,
        blockHash: block.block_hash,
        parentBlockHash: block.parent_hash,
        blockTimestamp: 100,
        blockTransactions: ["0x1", "0x2"],
        timeDiff: 10,
        tps: 0.2,
        transaction: 2,
        totalTransactions: 2,
        gasprice: "10",
        gaspricefri: "20",
        averageFeeUSD: "1001.0000",
      }),
    );
    expect(mocks.getBlockWithReceipts.mock.calls).toEqual([[10]]);
    expect(mocks.getBlock.mock.calls).toEqual([[9]]);
  });

  it("handles an empty first block without a prior block or price lookup", async () => {
    mocks.getBlockWithReceipts.mockResolvedValue({ ...block, transactions: [] });
    const { result } = renderHook(() => useDataTransaction(0));
    await waitFor(() =>
      expect(result.current.blockData).toMatchObject({ timeDiff: null, tps: null, averageFeeUSD: "0.0000" }),
    );
    expect(mocks.getBlock).not.toHaveBeenCalled();
    expect(mocks.prices).not.toHaveBeenCalled();
  });

  it("keeps valid block data when the interval is zero or a fee currency has no quote", async () => {
    mocks.prices.mockResolvedValue({ strk: 2 });
    mocks.getBlock.mockResolvedValue({ timestamp: block.timestamp });
    const { result } = renderHook(() => useDataTransaction(10));
    await waitFor(() =>
      expect(result.current.blockData).toMatchObject({
        blockHash: block.block_hash,
        timeDiff: 0,
        tps: null,
        averageFeeUSD: null,
      }),
    );
  });

  it("reports provider errors and can retry", async () => {
    mocks.getBlockWithReceipts.mockRejectedValueOnce(new Error("unavailable"));
    const { result } = renderHook(() => useDataTransaction(10));
    await waitFor(() => expect(result.current.error).toBe("unavailable"));
    expect(result.current.blockData).toBeNull();
    await act(() => result.current.refetch());
    expect(result.current.error).toBeNull();
    expect(result.current.blockData?.blockNumber).toBe(10);
  });

  it("pauses automatic fetches while allowing a manual refresh", async () => {
    const { result, rerender } = renderHook(({ number }) => useDataTransaction(number), {
      initialProps: { number: 10 },
    });
    await waitFor(() => expect(result.current.blockData?.blockNumber).toBe(10));
    act(() => result.current.toggleFetching());
    rerender({ number: 12 });
    expect(result.current.isEnabled).toBe(false);
    expect(result.current.blockData).toBeNull();
    expect(mocks.getBlockWithReceipts).not.toHaveBeenCalledWith(12);
    await act(() => result.current.refetch());
    expect(result.current.blockData?.blockNumber).toBe(12);
    act(() => result.current.toggleFetching());
    expect(mocks.getBlockWithReceipts.mock.calls).toEqual([[10], [12], [12]]);
    await waitFor(() => expect(result.current.blockData?.blockNumber).toBe(12));
  });

  it("ignores a late result for the previous block", async () => {
    let release!: (value: typeof block) => void;
    mocks.getBlockWithReceipts.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          release = resolve;
        }),
    );
    const { result, rerender } = renderHook(({ number }) => useDataTransaction(number), {
      initialProps: { number: 10 },
    });
    rerender({ number: 11 });
    await waitFor(() => expect(result.current.blockData?.blockNumber).toBe(11));
    await act(async () => {
      release(block);
    });
    expect(result.current.blockData?.blockNumber).toBe(11);
  });
});
