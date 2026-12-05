import { useScaffoldEventHistory } from "../useScaffoldEventHistory";
import { mockDeployedContractData } from "./seed/mockDeployedContractData";
import { renderHook, waitFor } from "@testing-library/react";
import { RpcProvider } from "starknet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../useDeployedContractInfo", () => ({
  useDeployedContractInfo: () => ({ data: mockDeployedContractData, isLoading: false }),
}));
const network = { rpcUrls: { public: { http: ["https://rpc.example"] } } };
vi.mock("../useTargetNetwork", () => ({ useTargetNetwork: () => ({ targetNetwork: network }) }));
vi.mock("../useBlockNumberContext", () => ({ useStarkBlockNumber: () => 1000n }));

describe("useScaffoldEventHistory", () => {
  // The committed test ABI describes this synthetic deployment and event.
  const config = {
    contractName: "YourContract" as never,
    eventName: "contracts::YourContract::YourContract::EventParser" as never,
    fromBlock: 1n,
    blockData: true,
    transactionData: true,
    receiptData: true,
  } as const;
  const mockEvents = [
    {
      transaction_hash: "0x32fd3f52de430871452ba8f0e919df62d62371ae14854970751bb218f907043",
      block_hash: "0x3b2711fe29eba45f2a0250c34901d15e37b495599fac1a74960a09cc83e1234",
      block_number: 4,
      from_address: "0x4157387adde0a8300c484badd9dcae316f3ce4aef745d724774c775201ae7a6",
      keys: [
        "0x5bd809fd302dcb761cc197e17ab97cea5927a14a155597700cd4780ce32953",
        "0x64b48806902a367c8598f4f95c305e8c1a1acba5f082d294a43793113115691",
        "0x0",
        "0x68656c6c6f20776f726c64",
        "0xb",
      ],
      data: ["0x1", "0x400", "0x0", "0x1", "0x2", "0x3", "0x4", "0x5", "0x2", "0xa", "0x14"],
    },
  ];

  beforeEach(() => {
    vi.spyOn(RpcProvider.prototype, "getEvents").mockResolvedValue({ events: mockEvents });
    vi.spyOn(RpcProvider.prototype, "getBlockWithTxHashes").mockResolvedValue({ block_hash: "0xabc" } as Awaited<
      ReturnType<RpcProvider["getBlockWithTxHashes"]>
    >);
    vi.spyOn(RpcProvider.prototype, "getTransactionByHash").mockResolvedValue({ transaction_hash: "0xdef" } as Awaited<
      ReturnType<RpcProvider["getTransactionByHash"]>
    >);
    vi.spyOn(RpcProvider.prototype, "getTransactionReceipt").mockResolvedValue({ transaction_hash: "0xdef" } as Awaited<
      ReturnType<RpcProvider["getTransactionReceipt"]>
    >);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([true, false])("decodes event calldata with formatting set to %s", async format => {
    const { result } = renderHook(() => useScaffoldEventHistory({ ...config, format }));
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeUndefined();
    const [event] = result.current.data;
    const args = {
      arr_val: [10n, 20n],
      bool_val: true,
      message: "hello world",
      sender: BigInt(mockEvents[0].keys[1]),
      tuple_val: { 0: 1n, 1: 2n, 2: 3n, 3: 4n, 4: 5n },
      u256_val: 1024n,
    };
    expect(event).toMatchObject({
      log: mockEvents[0],
      args,
      block: { block_hash: "0xabc" },
      transaction: { transaction_hash: "0xdef" },
      receipt: { transaction_hash: "0xdef" },
    });
    expect(event.parsedArgs).toEqual(
      format ? { ...args, sender: "0x064b48806902a367c8598f4F95C305e8c1a1aCbA5f082D294a43793113115691" } : null,
    );
    expect(event.type.map((member: { name: string }) => member.name)).toEqual([
      "sender",
      "message",
      "bool_val",
      "u256_val",
      "tuple_val",
      "arr_val",
    ]);
    expect(RpcProvider.prototype.getEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        address: mockDeployedContractData.address,
        from_block: { block_number: 1 },
        to_block: { block_number: 1000 },
      }),
    );
  });

  it("leaves disabled event history empty without querying the provider", () => {
    const { result } = renderHook(() => useScaffoldEventHistory({ ...config, enabled: false }));
    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(RpcProvider.prototype.getEvents).not.toHaveBeenCalled();
  });
});
