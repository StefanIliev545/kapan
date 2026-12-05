import { decodeFunctionData, encodeAbiParameters, encodeFunctionResult, multicall3Abi } from "viem";

// No private key or signer exists for this test provider. Only browser-intercepted
// responses assign balances to the synthetic account and market.
const address = number => `0x${number.toString(16).padStart(40, "0")}`;
const wallet = address(101);
const loanToken = address(102);
const market = {
  id: "smoke-test",
  uniqueKey: `0x${"ab".repeat(32)}`,
  collateralAsset: { address: address(103), symbol: "WETH", decimals: 18, priceUsd: 2000 },
  loanAsset: { address: loanToken, symbol: "USDC", decimals: 6, priceUsd: 1 },
  oracle: { address: address(104) },
  irmAddress: address(105),
  lltv: "800000000000000000",
  state: { supplyAssets: 10000, borrowAssets: 4000, utilization: 0.4, supplyApy: 0.02, borrowApy: 0.04 },
};

const position = {
  market,
  collateral: 1e18, collateralRaw: "1000000000000000000", collateralValueInLoanUnits: "2000000000",
  borrowAssets: 1e9, borrowAssetsRaw: "1000000000", borrowShares: "1000000000",
  supplyAssets: 0, supplyAssetsRaw: "0", supplyShares: "0", healthFactor: 1.6,
};

const bitcoinMarket = {
  ...market,
  id: "smoke-test-bitcoin",
  uniqueKey: `0x${"cd".repeat(32)}`,
  collateralAsset: { address: address(106), symbol: "cbBTC", decimals: 8, priceUsd: 80000 },
  oracle: { address: address(107) },
};

const bitcoinPosition = {
  market: bitcoinMarket,
  collateral: 12_500_000, collateralRaw: "12500000", collateralValueInLoanUnits: "10000000000",
  borrowAssets: 3_750_000_000, borrowAssetsRaw: "3750000000", borrowShares: "3750000000",
  supplyAssets: 0, supplyAssetsRaw: "0", supplyShares: "0", healthFactor: null,
};

function balanceResult(to, data) {
  const expectedBalanceOf = `0x70a08231${wallet.slice(2).padStart(64, "0")}`;
  if (to?.toLowerCase() === loanToken && data?.toLowerCase() === expectedBalanceOf) {
    return encodeAbiParameters([{ type: "uint256" }], [600_000_000n]); // 600 USDC
  }
}

function rpcResponse({ method, params, id }) {
  const response = { jsonrpc: "2.0", id };
  if (method === "eth_chainId") return { ...response, result: "0x2105" }; // Base
  if (method === "eth_blockNumber") return { ...response, result: "0x1000000" };
  if (method === "eth_call") {
    const call = params[0];
    const balance = balanceResult(call.to, call.data);
    if (balance) return { ...response, result: balance };
    if (call.data?.startsWith("0x82ad56cb")) {
      const { args: [calls] } = decodeFunctionData({ abi: multicall3Abi, data: call.data });
      const result = calls.map(({ target, callData }) => {
        const value = balanceResult(target, callData);
        return { success: Boolean(value), returnData: value ?? "0x" };
      });
      return { ...response, result: encodeFunctionResult({ abi: multicall3Abi, functionName: "aggregate3", result }) };
    }
  }
  return { ...response, error: { code: -32601, message: "Outside the test fixture" } };
}

export async function installFundedMorphoWallet(context, baseURL) {
  await context.addInitScript(account => {
    const info = {
      uuid: "4cb7b331-a043-43eb-8737-d48180517a45",
      name: "Kapan test wallet",
      rdns: "test.kapan.synthetic-wallet",
      icon: "data:image/svg+xml;base64,PHN2Zy8+",
    };
    window.testWalletWrites = [];
    localStorage.setItem("wagmi.recentConnectorId", JSON.stringify(info.rdns));
    const provider = {
      on() {}, removeListener() {},
      async request({ method }) {
        if (method === "eth_accounts" || method === "eth_requestAccounts") return [account];
        if (method === "eth_chainId") return "0x2105";
        if (/^(eth_send|eth_sign|personal_sign|wallet_send|wallet_grant)/.test(method)) window.testWalletWrites.push(method);
        throw Object.assign(new Error("Unsupported test wallet request"), { code: 4200 });
      },
    };
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: { info, provider } }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  }, wallet);

  await context.routeWebSocket(/.*/, socket => socket.close());
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === baseURL) {
      if (url.pathname === "/api/morpho/8453/positions-onchain" && url.searchParams.get("user")?.toLowerCase() === wallet) {
        return route.fulfill({ json: { userByAddress: { address: wallet, marketPositions: [position, bitcoinPosition] } } });
      }
      if (url.pathname === "/api/morpho/8453/markets") return route.fulfill({ json: { markets: { items: [market, bitcoinMarket] } } });
      if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 503, json: { error: "Outside the test fixture" } });
      return route.continue();
    }
    const cors = { "access-control-allow-origin": baseURL, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (request.method() === "POST" && request.headers()["content-type"]?.includes("application/json")) {
      const payload = request.postDataJSON();
      if (payload?.jsonrpc || (Array.isArray(payload) && payload[0]?.jsonrpc)) {
        return route.fulfill({ headers: cors, json: Array.isArray(payload) ? payload.map(rpcResponse) : rpcResponse(payload) });
      }
    }
    return route.abort();
  });
}
