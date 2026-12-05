// @vitest-environment node
import { type Address, type Hex, encodeFunctionResult, zeroHash } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "~~/app/api/orders/route";
import contracts from "~~/contracts/hardhat/deployedContracts";

const mock = vi.hoisted(() => ({
  read: vi.fn(),
  values: vi.fn(),
  insertResult: vi.fn(),
  update: vi.fn(),
  updateResult: vi.fn(),
  ownerResult: vi.fn(),
  db: vi.fn(),
}));
vi.mock("../orderNetwork", () => ({
  orderNetwork: (chainId: number) => chainId === 8453,
  orderRpcClient: () => ({ readContract: mock.read }),
}));
vi.mock("~~/lib/db", async importOriginal => ({
  ...(await importOriginal<typeof import("~~/lib/db")>()),
  getDb: mock.db,
}));

const user = "0x0000000000000000000000000000000000000001" as Address;
const sell = "0x0000000000000000000000000000000000000002" as Address;
const buy = "0x0000000000000000000000000000000000000003" as Address;
const salt = ("0x" + "ab".repeat(32)) as Hex;
const orderHash = ("0x" + "cd".repeat(32)) as Hex;
const claim = {
  userAddress: user,
  sellToken: sell,
  buyToken: buy,
  sellAmount: "1000",
  buyAmount: "2000",
  chainId: 8453,
  orderUid: salt,
};
const limit = {
  protocolId: "0x00000001",
  protocolContext: "0x",
  sellToken: sell,
  buyToken: buy,
  sellDecimals: 6,
  buyDecimals: 6,
  limitPrice: 200000000n,
  triggerAbovePrice: false,
  totalSellAmount: 1000n,
  totalBuyAmount: 2000n,
  numChunks: 1,
  maxSlippageBps: 0n,
  isKindBuy: false,
} as const;

function context(overrides: { trigger?: Address; owner?: Address; totalBuyAmount?: bigint; isKindBuy?: boolean } = {}) {
  const triggerParams = {
    ...limit,
    totalBuyAmount: overrides.totalBuyAmount ?? limit.totalBuyAmount,
    isKindBuy: overrides.isKindBuy ?? false,
  };
  return {
    status: 1,
    createdAt: 1700000000n,
    params: {
      user: overrides.owner ?? user,
      trigger: overrides.trigger ?? contracts[8453].LimitPriceTrigger.address,
      sellToken: sell,
      buyToken: buy,
      isKindBuy: triggerParams.isKindBuy,
      triggerStaticData: encodeFunctionResult({
        abi: contracts[8453].LimitPriceTrigger.abi,
        functionName: "decodeTriggerParams",
        result: triggerParams,
      }),
    },
  };
}

function submit(body: unknown) {
  return POST(new Request("http://localhost/api/orders", { method: "POST", body: JSON.stringify(body) }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.db.mockReturnValue({
    insert: () => ({ values: mock.values }),
    update: () => ({ set: mock.update }),
    select: () => ({ from: () => ({ where: () => ({ limit: mock.ownerResult }) }) }),
  });
  mock.values.mockReturnValue({ onConflictDoNothing: () => ({ returning: mock.insertResult }) });
  mock.insertResult.mockResolvedValue([{ id: "stored", createdAt: new Date(1700000000_000) }]);
  mock.update.mockReturnValue({ where: () => ({ returning: mock.updateResult }) });
  mock.updateResult.mockResolvedValue([{ id: "stored", createdAt: new Date(1700000000_000) }]);
});

describe("conditional order registration", () => {
  it("recovers a missing hash and writes only the signed identity and verified amounts", async () => {
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context());
    const response = await submit({ ...claim, validTo: "2050-01-01", protocol: "<invalid>", sellTokenSymbol: "USDC" });
    expect(response.status).toBe(201);
    expect(mock.read.mock.calls[0][0]).toMatchObject({
      address: contracts[8453].KapanConditionalOrderManager.address,
      functionName: "userSaltToOrderHash",
      args: [user, salt],
    });
    expect(mock.read.mock.calls[1][0]).toMatchObject({ functionName: "getOrder", args: [orderHash] });
    expect(mock.values).toHaveBeenCalledWith(
      expect.objectContaining({
        orderHash,
        salt,
        sellAmount: "1000",
        buyAmount: "2000",
        sellTokenSymbol: "USDC",
        protocol: undefined,
      }),
    );
    expect(mock.values.mock.calls[0][0]).not.toHaveProperty("validTo");
  });

  it.each([
    { sellToken: user },
    { orderHash: salt },
    { buyToken: user },
    { sellAmount: "1001" },
    { buyAmount: "2001" },
  ])("rejects mismatched claims", async mismatch => {
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context());
    expect((await submit({ ...claim, ...mismatch })).status).toBe(422);
    expect(mock.db).not.toHaveBeenCalled();
  });

  it.each([{ owner: buy }, { trigger: sell }])(
    "requires the actual account and deployed limit trigger",
    async mismatch => {
      mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context(mismatch));
      expect((await submit(claim)).status).toBe(422);
      expect(mock.db).not.toHaveBeenCalled();
    },
  );

  it("uses the chain target for older buffered close and repay requests", async () => {
    mock.read
      .mockResolvedValueOnce(orderHash)
      .mockResolvedValueOnce(context({ isKindBuy: true, totalBuyAmount: 2001n }));
    expect((await submit({ ...claim, orderType: "close_position" })).status).toBe(201);
    expect(mock.values.mock.calls[0][0].buyAmount).toBe("2001");
  });

  it("validates the encoded price when collateral swaps specify their buy target only as a rate", async () => {
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context({ totalBuyAmount: 0n }));
    expect((await submit(claim)).status).toBe(201);
    expect(mock.values.mock.calls[0][0].buyAmount).toBe("2000");
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context({ totalBuyAmount: 0n }));
    expect((await submit({ ...claim, buyAmount: "2100" })).status).toBe(422);
  });

  it("recovers matching records on retry without erasing previous fills or status", async () => {
    mock.insertResult.mockResolvedValue([]);
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context());
    expect((await submit(claim)).status).toBe(200);
    expect(mock.update.mock.calls[0][0]).toMatchObject({ orderHash, salt });
    expect(mock.update.mock.calls[0][0]).not.toHaveProperty("status");
    expect(mock.update.mock.calls[0][0]).not.toHaveProperty("filledBuyAmount");
  });

  it("declines a conflicting verified identity in the same wallet and chain", async () => {
    mock.insertResult.mockResolvedValue([]);
    mock.updateResult.mockResolvedValue([]);
    mock.ownerResult.mockResolvedValue([{ address: user, chainId: 8453 }]);
    mock.read.mockResolvedValueOnce(orderHash).mockResolvedValueOnce(context());
    expect((await submit(claim)).status).toBe(409);
  });

  it.each([
    { address: buy, chainId: 8453 },
    { address: user, chainId: 1 },
  ])("records and retries a verified salt already used in another scope", async owner => {
    mock.ownerResult.mockResolvedValue([owner]);
    mock.updateResult.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    mock.insertResult
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "scoped" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mock.read
      .mockResolvedValueOnce(orderHash)
      .mockResolvedValueOnce(context())
      .mockResolvedValueOnce(orderHash)
      .mockResolvedValueOnce(context());
    expect((await submit(claim)).status).toBe(201);
    expect((await submit(claim)).status).toBe(200);
    const scopedId = `${claim.chainId}:${user}:${salt}`;
    expect(mock.values.mock.calls.map(([value]) => value.orderUid)).toEqual([salt, scopedId, salt, scopedId]);
  });

  it("does not write during provider outages or while a confirmed order is unavailable", async () => {
    mock.read.mockRejectedValueOnce(new Error("RPC offline"));
    expect((await submit(claim)).status).toBe(503);
    mock.read.mockResolvedValueOnce(zeroHash);
    expect((await submit(claim)).status).toBe(404);
    expect(mock.db).not.toHaveBeenCalled();
  });

  it.each([null, { ...claim, sellAmount: "invalid" }, { ...claim, chainId: 100 }, { ...claim, salt: orderHash }])(
    "rejects invalid input without RPC",
    async input => {
      expect((await submit(input)).status).toBe(400);
      expect(mock.read).not.toHaveBeenCalled();
    },
  );
});
