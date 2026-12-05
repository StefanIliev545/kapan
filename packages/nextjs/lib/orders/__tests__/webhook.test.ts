// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../../../app/api/webhooks/order-fill/route";
import { syncOrderFills } from "../syncOrderFills";

vi.mock("../syncOrderFills", () => ({
  syncOrderFills: vi.fn(),
  orderNetwork: (chainId: number) => chainId === 8453,
}));
const key = "test-webhook-key";
const body = JSON.stringify({ type: "GRAPHQL", event: { data: { block: { number: 12, logs: [{ index: 0 }] } } } });
const signed = createHmac("sha256", key).update(body).digest("hex");
function request(signature?: string, payload = body) {
  return new Request("https://example.test/api/webhooks/order-fill?chainId=8453", {
    method: "POST", headers: signature ? { "x-alchemy-signature": signature } : {}, body: payload,
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ALCHEMY_WEBHOOK_SIGNING_KEY_8453", key);
  vi.stubEnv("ALCHEMY_WEBHOOK_SIGNING_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

it("requires a configured key and an authentic signature", async () => {
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request("a".repeat(64)))).status).toBe(401);
  expect((await POST(request(signed, body + " "))).status).toBe(401);
  vi.stubEnv("ALCHEMY_WEBHOOK_SIGNING_KEY_8453", "");
  expect((await POST(request(signed))).status).toBe(503);
  expect(syncOrderFills).not.toHaveBeenCalled();
});
it("only passes signed chain and block coordinates to reconciliation", async () => {
  vi.mocked(syncOrderFills).mockResolvedValue(1);
  expect(await (await POST(request(signed))).json()).toEqual({ processed: 1 });
  expect(syncOrderFills).toHaveBeenCalledExactlyOnceWith(8453, { blockNumbers: [12n] });
});
it("returns a retryable failure if finality or persistence is unavailable", async () => {
  vi.mocked(syncOrderFills).mockRejectedValue(new Error("not finalized"));
  const response = await POST(request(signed));
  expect(response.status).toBe(503);
  expect(response.headers.get("Retry-After")).toBe("60");
});
it("accepts signed legacy address activity and deduplicates block hints", async () => {
  const legacy = JSON.stringify({ type: "ADDRESS_ACTIVITY", event: {
    network: "BASE_MAINNET", activity: [{ blockNum: "0xc" }, { blockNum: "0xc" }],
  } });
  vi.mocked(syncOrderFills).mockResolvedValue(0);
  expect((await POST(request(createHmac("sha256", key).update(legacy).digest("hex"), legacy))).status).toBe(200);
  expect(syncOrderFills).toHaveBeenCalledExactlyOnceWith(8453, { blockNumbers: [12n] });
});


it("ignores signed empty blocks without an RPC request", async () => {
  const empty = JSON.stringify({ type: "GRAPHQL", event: { data: { block: { number: 12, logs: [] } } } });
  const result = await POST(request(createHmac("sha256", key).update(empty).digest("hex"), empty));
  expect(await result.json()).toEqual({ processed: 0 });
  expect(syncOrderFills).not.toHaveBeenCalled();
});
