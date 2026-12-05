import type { RouteExtended } from "@lifi/widget";
import { formatUnits } from "viem";
import { getBridgeEntry, saveBridgeEntry, updateBridgeEntry, type BridgeHistoryEntry } from "./bridgeHistory";

type Widget = Pick<typeof import("@lifi/widget"), "widgetEvents" | "WidgetEvent">;
let subscribed = false;

// Keep the verified cross-device copy in step with local events. The server verifies
// the transaction with the bridge provider before it accepts an update.
const pendingWrites = new Map<string, Promise<void>>();
function syncBridge(routeId: string) {
  const entry = getBridgeEntry(routeId);
  if (!entry?.userAddress || !entry.sendingTxHash) return;
  const { userAddress, sendingTxHash, fromChainId, toChainId } = entry;
  const prior = pendingWrites.get(routeId) ?? Promise.resolve();
  const next = prior.then(async () => {
    await fetch("/api/bridges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userAddress, sendingTxHash, fromChainId, toChainId }),
    });
  }).catch(() => { /* The in-browser history survives failed remote lookups. */ });
  pendingWrites.set(routeId, next);
  void next.then(() => {
    if (pendingWrites.get(routeId) === next) pendingWrites.delete(routeId);
  });
}

// Subscribe when the widget is requested. Its emitter continues reporting after the modal closes.
export function registerBridgeTracking({ widgetEvents, WidgetEvent }: Widget) {
  if (subscribed) return;
  subscribed = true;
  widgetEvents.on(WidgetEvent.RouteExecutionStarted, route => {
    const entry: BridgeHistoryEntry = {
      routeId: route.id,
      fromChainId: route.fromChainId,
      toChainId: route.toChainId,
      fromTokenSymbol: route.fromToken.symbol,
      toTokenSymbol: route.toToken.symbol,
      fromTokenLogoURI: route.fromToken.logoURI,
      toTokenLogoURI: route.toToken.logoURI,
      fromAmount: formatAmount(route.fromAmount, route.fromToken.decimals),
      toAmount: formatAmount(route.toAmount, route.toToken.decimals),
      fromAmountUSD: route.fromAmountUSD,
      toAmountUSD: route.toAmountUSD,
      userAddress: route.fromAddress ?? route.steps[0]?.action.fromAddress,
      status: "pending",
      createdAt: Date.now(),
    };
    saveBridgeEntry(entry);
  });
  widgetEvents.on(WidgetEvent.RouteExecutionUpdated, ({ route, process }) => {
    if (!process.txHash) return;
    if (process.type === "RECEIVING_CHAIN") {
      updateBridgeEntry(route.id, { receivingTxHash: process.txHash, receivingTxLink: process.txLink });
    } else if (process.type === "CROSS_CHAIN" || process.type === "SWAP") {
      if (process.chainId !== undefined && process.chainId !== route.fromChainId) return;
      if (getBridgeEntry(route.id)?.sendingTxHash === process.txHash) return;
      updateBridgeEntry(route.id, { sendingTxHash: process.txHash, sendingTxLink: process.txLink });
      syncBridge(route.id);
    }
  });
  widgetEvents.on(WidgetEvent.RouteExecutionCompleted, (route: RouteExtended) => {
    const execution = route.steps[route.steps.length - 1]?.execution;
    const received = execution?.process.find(process => process.type === "RECEIVING_CHAIN" && process.txHash);
    updateBridgeEntry(route.id, {
      status: "done",
      completedAt: Date.now(),
      toAmount: formatAmount(execution?.toAmount ?? route.toAmount, route.toToken.decimals),
      ...(received && { receivingTxHash: received.txHash, receivingTxLink: received.txLink }),
    });
    syncBridge(route.id);
  });
  widgetEvents.on(WidgetEvent.RouteExecutionFailed, ({ route }) => {
    updateBridgeEntry(route.id, { status: "failed", completedAt: Date.now() });
    syncBridge(route.id);
  });
}

function formatAmount(raw: string, decimals: number) {
  try {
    return formatUnits(BigInt(raw), decimals);
  } catch {
    return raw;
  }
}
