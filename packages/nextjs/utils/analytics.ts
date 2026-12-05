import { visitCampaign } from "./campaign";
import { track as sendEvent } from "@vercel/analytics";

type TransactionAction =
  | "close_with_collateral"
  | "collateral_swap"
  | "debt_swap"
  | "deposit_and_borrow"
  | "multiply"
  | "refinance"
  | "token_action";
type TransactionStage =
  | "modal_open"
  | "tx_begin"
  | "tx_complete"
  | "conditional_order_begin"
  | "conditional_order_complete"
  | "limit_order_begin"
  | "limit_order_complete";
export type AnalyticsEvent =
  | `${TransactionAction}_${TransactionStage}`
  | "Explore markets"
  | "Market explored"
  | "To App conversion"
  | "Network switched event"
  | "network_filter_select"
  | "wallet_connected"
  | "wallet_disconnected";

const networks = [
  "evm",
  "starknet",
  "ethereum",
  "base",
  "arbitrum",
  "arbitrum one",
  "optimism",
  "op mainnet",
  "linea",
  "unichain",
  "plasma",
  "hardhat",
  "mainnet",
  "starknet mainnet",
  "starknet devnet",
  "all",
];
const protocols = [
  "aave",
  "aave v3",
  "aavev3",
  "spark",
  "compound",
  "compound v3",
  "compoundv3",
  "morpho",
  "morpho blue",
  "morpho-blue",
  "euler",
  "venus",
  "vesu",
  "vesu v1",
  "vesu v2",
  "vesu_v2",
  "nostra",
  "zerolend",
  "alchemix",
  "uniswap",
  "pendle",
  "wallet",
  "router",
];
const dimensions: Record<string, readonly string[]> = {
  action: ["borrow", "deposit", "withdraw", "repay"],
  button: ["landing header", "landing hero", "landing start", "about page cta", "info page cta"],
  connector: [
    "metamask",
    "coinbase wallet",
    "walletconnect",
    "argent x",
    "ready wallet",
    "braavos",
    "rainbow",
    "safe",
    "injected",
    "cartridge",
    "rabby",
    "trust wallet",
  ],
  executionType: ["limit", "market"],
  mode: ["batched", "conditional", "sequential", "market", "limit"],
  network: networks,
  networkId: networks,
  orderSystem: ["conditional", "cow"],
  positionType: ["supply", "collateral", "borrow", "debt"],
  protocol: protocols,
  fromProtocol: protocols,
  toProtocol: protocols,
  status: ["error", "submitted", "success", "batched"],
};
const booleanDimensions = ["isReconnected", "preferBatching", "batchingUsed", "isMax"];
const evmChainIds = [1, 10, 130, 8453, 9745, 31337, 42161, 59144];
const starknetChainIds = ["534e5f4d41494e", "534e5f5345504f4c4941"];

const publicPaths = [
  "/",
  "/markets",
  "/orders",
  "/rates",
  "/info",
  "/about",
  "/blog",
  "/app",
  "/contracts",
  "/privacy",
  "/license",
];

function analyticsPath(path: string) {
  const trimmed = path.replace(/\/+$/, "") || "/";
  if (publicPaths.includes(trimmed)) return trimmed;
  const [section, detail, asset] = trimmed.slice(1).split("/");
  if (section === "rates" && networks.includes(detail)) return `/rates/${detail}${asset ? "/asset" : ""}`;
  if (section === "rates" && detail === "[chain]") return asset ? "/rates/network/asset" : "/rates/network";
  if (section === "orders") return "/orders/detail";
  if (section === "blog") return "/blog/article";
  if (section === "tx" || section === "transaction") return "/tx/detail";
  return "/other";
}

// The SDK exposes URLs on pageviews, custom events and performance measurements.
export function redactAnalyticsUrl<T extends { url: string; route?: string }>(event: T): T | null {
  try {
    const url = new URL(event.url, "https://kapan.finance");
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const search = visitCampaign(url.search).toString();
    const relative = analyticsPath(url.pathname) + (search ? `?${search}` : "");
    const clean = event.url.startsWith("/") ? relative : url.origin + relative;
    return { ...event, url: clean, ...(event.route ? { route: analyticsPath(event.route) } : {}) };
  } catch {
    return null;
  }
}

// All custom events pass through this boundary before the SDK receives their properties.
export function track(name: AnalyticsEvent, input: Record<string, unknown> = {}) {
  const data: Record<string, string | number | boolean> = {};
  for (const [key, values] of Object.entries(dimensions)) {
    const value = input[key];
    if (typeof value !== "string") continue;
    if (values.includes(value.toLowerCase())) data[key] = value;
    else if (key === "connector") data[key] = "other";
  }
  for (const key of booleanDimensions) {
    if (typeof input[key] === "boolean") data[key] = input[key];
  }
  const chainId = input.chainId;
  if (typeof chainId === "number" && evmChainIds.includes(chainId)) data.chainId = chainId;
  if (typeof chainId === "string" && starknetChainIds.includes(chainId.replace(/^0x/, ""))) data.chainId = chainId;
  if (typeof window !== "undefined") {
    for (const [key, value] of visitCampaign(window.location.search)) data[key] = value;
  }
  sendEvent(name, data);
}
