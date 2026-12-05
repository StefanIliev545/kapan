// @vitest-environment node
import { NextRequest } from "next/server";
import { PATCH } from "../[routeId]/route";
import { verifiedBridgeId } from "../history.server";
import { GET, POST } from "../route";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: vi.fn(), values: vi.fn(), getDb: vi.fn(), fetch: vi.fn() }));
vi.mock("~~/lib/db", async () => ({ ...(await import("~~/lib/db/schema")), getDb: mocks.getDb }));
const wallet = `0x${"a".repeat(40)}`;
const txHash = `0x${"b".repeat(64)}`;
const receivingHash = `0x${"c".repeat(64)}`;
const identity = { userAddress: wallet, fromChainId: 1, toChainId: 8453, sendingTxHash: txHash };
const routeId = `tx:1:${txHash}`;
const url = "https://example.test/api/bridges";
const transfer = {
  status: "DONE",
  metadata: { integrator: "kapan-finance" },
  fromAddress: wallet,
  sending: {
    chainId: 1,
    txHash,
    amount: "1234567",
    amountUSD: "1.23",
    token: { decimals: 6, symbol: "USDC" },
    timestamp: 100,
  },
  receiving: {
    chainId: 8453,
    txHash: receivingHash,
    amount: "1123456",
    token: { decimals: 6, symbol: "USDC" },
    timestamp: 130,
  },
};
const submit = (body: object) => POST(new NextRequest(url, { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.fetch);
  const query = { orderBy: () => ({ limit: mocks.rows }), limit: mocks.rows };
  mocks.getDb.mockReturnValue({
    select: () => ({ from: () => ({ where: () => query }) }),
    insert: () => ({ values: mocks.values }),
  });
  mocks.values.mockImplementation(row => ({ onConflictDoUpdate: () => ({ returning: async () => [row] }) }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bridge history provenance", () => {
  it("keeps a route local until a transaction exists and rejects malformed identities", async () => {
    expect((await submit({ ...identity, sendingTxHash: undefined, status: "done" })).status).toBe(202);
    expect((await submit({ ...identity, sendingTxHash: "invalid" })).status).toBe(400);
    expect((await GET(new NextRequest(`${url}?wallet=invalid`))).status).toBe(400);
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("derives both transaction identities, completion, symbols and exact token amounts from LI.FI", async () => {
    mocks.fetch.mockResolvedValue(Response.json(transfer));
    const result = await submit({
      ...identity,
      routeId: "widget",
      status: "failed",
      toAmount: "999999",
      fromTokenSymbol: "irrelevant",
    });
    expect(result.status).toBe(200);
    const data = await result.json();
    expect(data.verified).toBe(true);
    expect(data.bridge).toMatchObject({
      routeId,
      ...identity,
      status: "done",
      fromAmount: "1.234567",
      toAmount: "1.123456",
      fromTokenSymbol: "USDC",
      receivingTxHash: receivingHash,
      completedAt: new Date(130000).toISOString(),
    });
    expect(mocks.values).toHaveBeenCalledOnce();
  });

  it("retains a verified refund result locally when the database is unavailable", async () => {
    mocks.fetch.mockResolvedValue(Response.json({ ...transfer, substatus: "REFUNDED" }));
    mocks.values.mockImplementation(() => {
      throw new Error("database offline");
    });
    const response = await submit(identity);
    expect(await response.json()).toMatchObject({ verified: true, persisted: false, bridge: { status: "failed" } });
  });

  it.each([
    { fromAddress: `0x${"d".repeat(40)}` },
    { sending: { ...transfer.sending, chainId: 10 } },
    { receiving: { ...transfer.receiving, chainId: 10 } },
    { sending: { ...transfer.sending, txHash: receivingHash } },
  ])("rejects mismatched provider identities", async override => {
    mocks.fetch.mockResolvedValue(Response.json({ ...transfer, ...override }));
    expect((await submit(identity)).status).toBe(409);
    expect(mocks.values).not.toHaveBeenCalled();
  });

  it.each([
    { status: "PENDING" },
    { ...transfer, metadata: { integrator: "other" } },
    { ...transfer, receiving: { chainId: 8453 } },
  ])("defers incomplete or unrelated observations", async upstream => {
    mocks.fetch.mockResolvedValue(Response.json(upstream));
    expect((await submit(identity)).status).toBe(202);
    expect(mocks.values).not.toHaveBeenCalled();
  });

  it("verifies a legacy PATCH independently of client-provided terminal state", async () => {
    mocks.rows.mockResolvedValue([{ ...identity, routeId: "legacy" }]);
    mocks.fetch.mockResolvedValue(Response.json({ status: "PENDING" }));
    const result = await PATCH(
      new NextRequest(url, { method: "PATCH", body: JSON.stringify({ status: "done", toAmount: "88" }) }),
      { params: Promise.resolve({ routeId: "legacy" }) },
    );
    expect(result.status).toBe(202);
    expect(mocks.values).not.toHaveBeenCalled();
  });

  it("reads verified history and returns only transaction identities for historic rows pending verification", async () => {
    const saved = { ...identity, routeId, id: verifiedBridgeId(routeId), status: "done" };
    mocks.rows.mockResolvedValue([
      saved,
      { ...identity, routeId, id: "057b44c1-8c31-4010-95ba-f9fe67defa6c", toAmount: "42" },
      { ...identity, routeId: "unsubmitted", sendingTxHash: null },
    ]);
    const response = await GET(new NextRequest(`${url}?wallet=${wallet}`));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ bridges: [saved], candidates: [identity] });
  });
});
