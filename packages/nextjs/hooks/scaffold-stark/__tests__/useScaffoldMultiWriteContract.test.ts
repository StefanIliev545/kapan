import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { createContractCall, useScaffoldMultiWriteContract } from "../useScaffoldMultiWriteContract";

const mocks = vi.hoisted(() => ({
  network: vi.fn(),
  send: vi.fn(),
  populate: vi.fn(),
}));
vi.mock("../useSmartTransactor", () => ({ useSmartTransactor: () => mocks.send }));
vi.mock("../useTargetNetwork", () => ({ useTargetNetwork: () => ({ targetNetwork: { network: "mainnet", id: 1n } }) }));
vi.mock("@starknet-react/core", () => ({ useNetwork: mocks.network, useSendTransaction: () => ({}) }));
vi.mock("~~/utils/scaffold-stark/contract", () => ({ contracts: { mainnet: { Strk: { address: "0x1", abi: [] } } } }));
vi.mock("starknet", () => ({ Contract: class { populate = mocks.populate; } }));

const transfer = { contractAddress: "0x1", entrypoint: "transfer", calldata: ["123", "100", "0"] };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.network.mockReturnValue({ chain: { id: 1n } });
  mocks.send.mockResolvedValue("0x123");
  mocks.populate.mockReturnValue(transfer);
});

it("submits raw and populated calls in their original order", async () => {
  const descriptor = createContractCall("Strk", "transfer", ["0xabc", 100]);
  const raw = { ...transfer, entrypoint: "approve" };
  const { result } = renderHook(() => useScaffoldMultiWriteContract({ calls: [raw, descriptor] }));
  await expect(result.current.sendAsync()).resolves.toBe("0x123");
  expect(mocks.populate).toHaveBeenCalledWith("transfer", ["0xabc", 100]);
  expect(mocks.send).toHaveBeenCalledExactlyOnceWith([raw, transfer]);
});

it.each([{ chain: null }, { chain: { id: 2n } }])("requires a wallet on the target network", async network => {
  mocks.network.mockReturnValue(network);
  const { result } = renderHook(() => useScaffoldMultiWriteContract({ calls: [transfer] }));
  await expect(result.current.sendAsync()).rejects.toThrow();
  expect(mocks.send).not.toHaveBeenCalled();
});
