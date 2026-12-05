// @vitest-environment node
import { NextRequest } from "next/server";
import { GET, PUT } from "../[chainId]/app-data/route";
import { POST } from "../[chainId]/quote/route";
import { keccak256, stringToHex } from "viem";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("~~/utils/constants", () => ({ COW_API_URLS: { 1: "https://orderbook.example" } }));
const context = { params: Promise.resolve({ chainId: "1" }) };
const doc = { appCode: "Kapan", metadata: { version: 1 } };
const fullAppData = JSON.stringify(doc);
const hash = keccak256(stringToHex(fullAppData));
const read = () => new NextRequest(`https://test.local/?hash=${hash}`);
const write = () => new NextRequest("https://test.local/", { method: "PUT", body: JSON.stringify({ fullAppData }) });
const sellToken = `0x${"a".repeat(40)}`;
const buyToken = `0x${"b".repeat(40)}`;
const quote = () =>
  new NextRequest("https://test.local/", {
    method: "POST",
    body: JSON.stringify({ sellToken, buyToken, from: sellToken, kind: "sell", sellAmountBeforeFee: "10" }),
  });
afterEach(() => vi.unstubAllGlobals());
it("returns a parsed document to the app only when the exact bytes match its hash", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ fullAppData }))
      .mockResolvedValueOnce(Response.json({ fullAppData: "{}" })),
  );
  expect(await (await GET(read(), context)).json()).toEqual({ fullAppData: doc });
  expect((await GET(read(), context)).status).toBe(502);
});
it("checks registered and conflicting app data before returning success", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(`0x${"a".repeat(64)}`))
      .mockResolvedValueOnce(new Response("", { status: 409 }))
      .mockResolvedValueOnce(Response.json({ fullAppData })),
  );
  expect((await PUT(write(), context)).status).toBe(502);
  expect(await (await PUT(write(), context)).json()).toBe(hash);
});
it("rejects invalid quote amounts and responses for another asset", async () => {
  const info = { kind: "sell", sellToken, buyToken, sellAmount: "9", buyAmount: "20", feeAmount: "1" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ quote: { ...info, buyAmount: "1.5" } }))
      .mockResolvedValueOnce(Response.json({ quote: { ...info, buyToken: sellToken } }))
      .mockResolvedValueOnce(Response.json({ quote: info })),
  );
  expect((await POST(quote(), context)).status).toBe(502);
  expect((await POST(quote(), context)).status).toBe(502);
  expect(await (await POST(quote(), context)).json()).toEqual({ quote: info });
});
