import { useScaffoldWriteContract } from "../useScaffoldWriteContract";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ deployment: vi.fn(), chain: vi.fn(), transactor: vi.fn() }));
vi.mock("../useDeployedContractInfo", () => ({ useDeployedContractInfo: mocks.deployment }));
vi.mock("../useTargetNetwork", () => ({ useTargetNetwork: () => ({ targetNetwork: { id: 1n } }) }));
vi.mock("@starknet-react/core", () => ({ useNetwork: mocks.chain }));
vi.mock("../useSmartTransactor", () => ({ useSmartTransactor: () => mocks.transactor }));

const config = { contractName: "Eth", functionName: "transfer", args: ["0x1234", 1000] } as const;
const abi = [
  {
    type: "function",
    name: "transfer",
    inputs: [
      { name: "to", type: "core::felt252" },
      { name: "amount", type: "core::integer::u128" },
    ],
    outputs: [],
    state_mutability: "external",
  },
];

describe("useScaffoldWriteContract", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.chain.mockReturnValue({ chain: { id: 1n } });
    mocks.deployment.mockReturnValue({ data: { address: "0xabc", abi } });
    mocks.transactor.mockResolvedValue("0xtransaction");
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("populates a call using the deployed ABI and returns the smart transactor's result", async () => {
    const { result } = renderHook(() => useScaffoldWriteContract(config));
    await expect(result.current.sendAsync()).resolves.toBe("0xtransaction");
    expect(mocks.deployment).toHaveBeenCalledWith("Eth");
    expect(mocks.transactor).toHaveBeenCalledWith([
      { contractAddress: "0xabc", entrypoint: "transfer", calldata: ["4660", "1000"] },
    ]);
  });

  it("uses the values supplied when the user confirms an updated amount", async () => {
    const { result } = renderHook(() => useScaffoldWriteContract(config));
    await result.current.sendAsync({ args: ["0x2", 45] });
    expect(mocks.transactor).toHaveBeenCalledWith([
      { contractAddress: "0xabc", entrypoint: "transfer", calldata: ["2", "45"] },
    ]);
  });

  it.each(["unavailable deployment", "disconnected wallet", "network mismatch"])(
    "does not submit with %s",
    async scenario => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      if (scenario === "unavailable deployment") mocks.deployment.mockReturnValue({ data: undefined });
      if (scenario === "disconnected wallet") mocks.chain.mockReturnValue({ chain: undefined });
      if (scenario === "network mismatch") mocks.chain.mockReturnValue({ chain: { id: 2n } });
      const { result } = renderHook(() => useScaffoldWriteContract(config));
      await expect(result.current.sendAsync()).resolves.toBeUndefined();
      expect(mocks.transactor).not.toHaveBeenCalled();
    },
  );
});
