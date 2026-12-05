import { EventEmitter } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
import { getBridgeEntry } from "../bridgeHistory";
import { registerBridgeTracking } from "../bridgeTracking";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("tracks the selected route once and syncs its source transaction independently of the active wallet", async () => {
  const events = new EventEmitter();
  const widget = {
    WidgetEvent: {
      RouteExecutionStarted: "start",
      RouteExecutionUpdated: "update",
      RouteExecutionCompleted: "complete",
      RouteExecutionFailed: "failed",
    },
    widgetEvents: { on: vi.fn(events.on.bind(events)) },
  };
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", fetch);
  registerBridgeTracking(widget as unknown as Parameters<typeof registerBridgeTracking>[0]);
  registerBridgeTracking(widget as unknown as Parameters<typeof registerBridgeTracking>[0]);
  expect(widget.widgetEvents.on).toHaveBeenCalledTimes(4);

  const route = {
    id: "route-1", fromChainId: 1, toChainId: 8453, fromAddress: "0xabc",
    fromToken: { symbol: "ETH", decimals: 18 }, toToken: { symbol: "WETH", decimals: 18 },
    fromAmount: "1000000000000000001", toAmount: "990000000000000000", steps: [],
  };
  events.emit("start", route);
  events.emit("update", { route, process: { type: "TOKEN_ALLOWANCE", txHash: "0xapproval" } });
  expect(getBridgeEntry(route.id)).toMatchObject({ status: "pending", fromAmount: "1.000000000000000001" });
  expect(fetch).not.toHaveBeenCalled();

  const sent = { route, process: { type: "CROSS_CHAIN", txHash: "0xsource", chainId: 1 } };
  events.emit("update", sent);
  events.emit("update", sent);
  events.emit("complete", { ...route, steps: [{ execution: {
    toAmount: "980000000000000001", process: [{ type: "RECEIVING_CHAIN", txHash: "0xdest" }],
  } }] });
  expect(getBridgeEntry(route.id)).toMatchObject({
    userAddress: "0xabc", status: "done", sendingTxHash: "0xsource", receivingTxHash: "0xdest",
    toAmount: "0.980000000000000001",
  });
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  for (const [url, init] of fetch.mock.calls) {
    expect(url).toBe("/api/bridges");
    expect(JSON.parse(init.body)).toEqual({
      userAddress: "0xabc", fromChainId: 1, toChainId: 8453, sendingTxHash: "0xsource",
    });
  }
});
