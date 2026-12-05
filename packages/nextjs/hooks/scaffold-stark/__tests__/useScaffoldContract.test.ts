import { useScaffoldContract } from "../useScaffoldContract";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deployment: vi.fn(),
  account: vi.fn(),
  provider: { nodeUrl: "https://rpc.example" },
  call: vi.fn(),
  construct: vi.fn(),
}));
vi.mock("../useDeployedContractInfo", () => ({ useDeployedContractInfo: mocks.deployment }));
vi.mock("~~/hooks/useAccount", () => ({ useAccount: mocks.account }));
vi.mock("@starknet-react/core", () => ({ useProvider: () => ({ provider: mocks.provider }) }));
vi.mock("starknet", () => ({ Contract: mocks.construct }));

const deployed = { abi: [{ type: "function", name: "balance", inputs: [], outputs: [] }], address: "0x123" };
const renderContract = () => renderHook(() => useScaffoldContract({ contractName: "Strk" }));

describe("useScaffoldContract", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.deployment.mockReturnValue({ data: deployed, isLoading: false });
    mocks.account.mockReturnValue({ account: undefined });
    mocks.construct.mockImplementation(() => ({ ...deployed, call: mocks.call }));
  });

  it("creates a readable contract with the deployed ABI, address and provider", () => {
    const { result } = renderContract();
    expect(result.current.data?.address).toBe(deployed.address);
    expect(result.current.data?.abi).toEqual(deployed.abi);
    expect(mocks.construct).toHaveBeenCalledWith({ ...deployed, providerOrAccount: mocks.provider });
  });

  it("binds a connected wallet account", () => {
    const account = { address: "0x456" };
    mocks.account.mockReturnValue({ account });
    renderContract();
    expect(mocks.construct).toHaveBeenCalledWith({ ...deployed, providerOrAccount: account });
  });

  it.each([true, false])("reports deployment loading=%s for an unavailable contract", isLoading => {
    mocks.deployment.mockReturnValue({ data: undefined, isLoading });
    expect(renderContract().result.current).toEqual({ data: undefined, isLoading });
    expect(mocks.construct).not.toHaveBeenCalled();
  });

  it("places raw response options in the SDK options slot and preserves calldata", async () => {
    mocks.call.mockResolvedValue(["0x1"]);
    const { result } = renderContract();
    await expect(result.current.data?.call("balance", ["0xabc"], { blockIdentifier: 1 })).resolves.toEqual(["0x1"]);
    expect(mocks.call).toHaveBeenCalledOnce();
    expect(mocks.call).toHaveBeenCalledWith("balance", ["0xabc"], { blockIdentifier: 1, parseResponse: false });
  });

  it("falls back to the SDK response behavior when a raw call fails", async () => {
    mocks.call.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce("parsed");
    const { result } = renderContract();
    await expect(result.current.data?.call("balance")).resolves.toBe("parsed");
    expect(mocks.call).toHaveBeenNthCalledWith(1, "balance", undefined, { parseResponse: false });
    expect(mocks.call).toHaveBeenNthCalledWith(2, "balance", undefined, undefined);
  });

  it("respects explicit SDK response options", async () => {
    mocks.call.mockResolvedValue("parsed");
    const { result } = renderContract();
    await result.current.data?.call("balance", [], { parseResponse: true });
    expect(mocks.call).toHaveBeenCalledOnce();
    expect(mocks.call).toHaveBeenCalledWith("balance", [], { parseResponse: true });
  });
});
