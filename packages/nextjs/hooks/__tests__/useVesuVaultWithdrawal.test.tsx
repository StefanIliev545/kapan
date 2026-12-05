import { useLendingAction, type Action } from "../useLendingAction";
import { renderHook } from "@testing-library/react";
import { uint256 } from "starknet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const wallet = "0xaa";
const collateral = "0x11";
const debt = "0x22";
const vault = "0x33";
const router = "0x44";
const shares = 100_000_000n;
const assets = 150_000_000n;

const mocks = vi.hoisted(() => ({
  callContract: vi.fn(),
  send: vi.fn(),
  authorize: vi.fn(),
  vaultAddress: undefined as string | undefined,
  balance: undefined as bigint | undefined,
}));
vi.mock("~~/hooks/useAccount", () => ({
  useAccount: () => ({ address: wallet, account: { callContract: mocks.callContract } }),
}));
vi.mock("~~/hooks/scaffold-stark", () => ({
  useSmartTransactor: () => mocks.send,
  useDeployedContractInfo: () => ({ data: { address: router, abi: [] } }),
}));
vi.mock("../useTokenBalance", () => ({ useTokenBalance: () => ({ balance: 0n }) }));
vi.mock("~~/hooks/useLendingAuthorizations", () => ({
  useLendingAuthorizations: () => ({ getAuthorizations: mocks.authorize }),
}));
vi.mock("~~/hooks/useVesuV2Vault", () => ({
  useVesuV2Vault: (asset: string) => ({ vtokenAddress: asset === collateral ? mocks.vaultAddress : undefined }),
  useVesuV2VaultBalance: () => ({ balance: mocks.balance }),
}));

function renderAction(action: Action) {
  const borrow = action === "Borrow";
  return renderHook(() => useLendingAction("stark", action, borrow ? debt : collateral, "vesu_v2", 6, {
    protocolKey: "vesu_v2",
    poolAddress: "0x55",
    positionCounterpartToken: borrow ? collateral : "0x0",
    isVtoken: true,
    collateralToken: collateral,
  }, assets)).result;
}

const quantity = (amount: bigint) => {
  const { low, high } = uint256.bnToUint256(amount);
  return [low, high];
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.vaultAddress = vault;
  mocks.balance = shares;
  mocks.authorize.mockResolvedValue([]);
  mocks.callContract.mockResolvedValue(quantity(assets));
});
afterEach(() => vi.restoreAllMocks());

describe("Vesu V2 vault withdrawals", () => {
  it.each([["25.25", 25_250_000n], ["120.5", 120_500_000n]] as const)(
    "withdraws %s underlying tokens exactly when 100 shares are worth 150 tokens",
    async (input, underlying) => {
      const result = renderAction("Withdraw");
      await result.current.execute(input, false);
      expect(mocks.send).toHaveBeenCalledWith([{
        contractAddress: vault, entrypoint: "withdraw", calldata: [...quantity(underlying), wallet, wallet],
      }]);
      expect(mocks.callContract).not.toHaveBeenCalled();
    },
  );

  it("redeems the entire share balance for Max even when the displayed underlying balance is rounded", async () => {
    const result = renderAction("Withdraw");
    await result.current.execute("149.99", true);
    expect(mocks.send).toHaveBeenCalledWith([{
      contractAddress: vault, entrypoint: "redeem", calldata: [...quantity(shares), wallet, wallet],
    }]);
  });

  it.each([undefined, 0n])("blocks Max while the wallet share balance is %s", async balance => {
    mocks.balance = balance;
    const result = renderAction("Withdraw");
    await expect(result.current.buildCalls("150", true)).resolves.toBeNull();
    await expect(result.current.execute("150", true)).rejects.toThrow();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("waits for the vault lookup without falling back to the lending router", async () => {
    mocks.vaultAddress = undefined;
    const result = renderAction("Withdraw");
    await expect(result.current.execute("25")).rejects.toThrow();
    expect(mocks.callContract).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });
});

describe("borrowing against Vesu V2 vault shares", () => {
  it.each([assets, (1n << 128n) + 35n])("deposits the vault's previewed assets, preserving both limbs", async preview => {
    mocks.callContract.mockResolvedValueOnce(quantity(preview));
    const result = renderAction("Borrow");
    await result.current.execute("10");
    expect(mocks.callContract).toHaveBeenCalledWith({
      contractAddress: vault, entrypoint: "preview_redeem", calldata: quantity(shares),
    });
    const deposit = { token: collateral, amount: uint256.bnToUint256(preview), user: wallet };
    const borrow = { token: debt, amount: uint256.bnToUint256(10_000_000n), user: wallet };
    expect(mocks.authorize.mock.calls[0][0]).toMatchObject([{
      protocol_name: "vesu_v2",
      instructions: [{ variant: { Deposit: { basic: deposit } } }, { variant: { Borrow: { basic: borrow } } }],
    }]);
    expect(mocks.send).toHaveBeenCalledWith([
      { contractAddress: vault, entrypoint: "redeem", calldata: [...quantity(shares), wallet, wallet] },
      expect.objectContaining({ contractAddress: router, entrypoint: "process_protocol_instructions" }),
    ]);
  });

  it("revokes the pool delegation after the router processes the borrow in the same wallet request", async () => {
    const approve = { contractAddress: collateral, entrypoint: "approve", calldata: [router, ...quantity(assets)] };
    const grant = { contractAddress: "0x55", entrypoint: "modify_delegation", calldata: ["0x66", "0x1"] };
    mocks.authorize.mockResolvedValueOnce([approve, grant]);
    const result = renderAction("Borrow");
    await result.current.execute("10");
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledWith([
      { contractAddress: vault, entrypoint: "redeem", calldata: [...quantity(shares), wallet, wallet] },
      approve,
      grant,
      expect.objectContaining({ contractAddress: router, entrypoint: "process_protocol_instructions" }),
      { ...grant, calldata: ["0x66", "0x0"] },
    ]);
  });

  it.each([
    { response: [] },
    { response: ["0x01"] },
    { response: ["0x0", "0x0"] },
    { response: ["invalid", "0x0"] },
    { response: ["0x0", (1n << 128n).toString()] },
  ])("blocks a missing or invalid underlying amount $response", async ({ response }) => {
    mocks.callContract.mockResolvedValue(response);
    const result = renderAction("Borrow");
    await expect(result.current.buildCalls("10")).resolves.toBeNull();
    await expect(result.current.execute("10")).rejects.toThrow();
    expect(mocks.authorize).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("does not ask the wallet to execute when the preview read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.callContract.mockRejectedValueOnce(new Error("RPC unavailable"));
    const result = renderAction("Borrow");
    await expect(result.current.execute("10")).rejects.toThrow();
    expect(mocks.authorize).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
