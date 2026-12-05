// @vitest-environment node
import { NextRequest } from "next/server";
import { GET, POST } from "../[chainId]/orders/route";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("~~/utils/constants", () => ({ COW_API_URLS: { 1: "https://orderbook.example" } }));
const context = { params: Promise.resolve({ chainId: "1" }) };
const url = "https://example.test/api/cow/1/orders";
const upstream = vi.fn<typeof fetch>();
beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("forwards a signed order once, retains the JSON order UID and keeps the payload out of logs", async () => {
  const log = vi.spyOn(console, "log");
  const uid = `0x${"a".repeat(112)}`;
  upstream.mockResolvedValue(Response.json(uid, { status: 201 }));
  const body = JSON.stringify({ signature: "test-signature" });
  const response = await POST(new NextRequest(url, { method: "POST", body }), context);
  expect(upstream).toHaveBeenCalledOnce();
  expect(upstream).toHaveBeenCalledWith(
    "https://orderbook.example/api/v1/orders",
    expect.objectContaining({ method: "POST", body }),
  );
  expect(response.status).toBe(201);
  expect(await response.json()).toBe(uid);
  expect(log).not.toHaveBeenCalled();
});

it("returns structured orderbook errors when looking up an owner", async () => {
  upstream.mockResolvedValue(Response.json({ errorType: "RateLimit" }, { status: 429 }));
  const owner = `0x${"a".repeat(40)}`;
  const response = await GET(new NextRequest(`${url}?owner=${owner}`), context);
  expect(upstream).toHaveBeenCalledWith(`https://orderbook.example/api/v1/account/${owner}/orders`, expect.anything());
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ errorType: "RateLimit" });
});
