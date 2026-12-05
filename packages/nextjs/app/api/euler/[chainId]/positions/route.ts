import { serverAlchemyKey } from "~~/utils/server/alchemy";
import { eulerRates, vaultDetails } from "../../vaultData.server";
import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, getAddress, type Address, type PublicClient } from "viem";
import { mainnet, base, arbitrum, optimism, unichain, linea } from "viem/chains";

/** Discover controllers and enabled collateral across all 256 EVC subaccounts.
 * Underlying token identity and decimals come from the chain. Euler Data API V3 supplies optional APYs.
 */

const RPC_ENDPOINTS: Record<number, { url: string; chain: any }> = (() => {
  const A = serverAlchemyKey();
  const mk = (slug: string, pub: string) => (A ? `https://${slug}.g.alchemy.com/v2/${A}` : pub);
  return {
    1: { url: mk("eth-mainnet", "https://ethereum-rpc.publicnode.com"), chain: mainnet },
    10: { url: mk("opt-mainnet", "https://optimism-rpc.publicnode.com"), chain: optimism },
    130: { url: mk("unichain-mainnet", "https://unichain-rpc.publicnode.com"), chain: unichain },
    8453: { url: mk("base-mainnet", "https://base-rpc.publicnode.com"), chain: base },
    42161: { url: mk("arb-mainnet", "https://arbitrum-one-rpc.publicnode.com"), chain: arbitrum },
    59144: { url: mk("linea-mainnet", "https://linea-rpc.publicnode.com"), chain: linea },
  };
})();

// Euler EVC (Ethereum Vault Connector) per chain — verified on-chain via vault.EVC().
const EVC_ADDRESSES: Record<number, Address> = {
  1: "0x0C9a3dd6b8F28529d72d7f9cE918D493519EE383",
  10: "0xbfB28650Cd13CE879E7D56569Ed4715c299823E4",
  130: "0x2A1176964F5D7caE5406B627Bf6166664FE83c60",
  8453: "0x5301c7dD20bD945D2013b48ed0DEE3A284ca8989",
  42161: "0x6302ef0F34100CDDFb5489fbcB6eE1AA95CD1066",
  59144: "0xd8CeCEe9A04eA3d941a959F68fb4486f23271d09",
};

const EVC_ABI = [
  { name: "getCollaterals", type: "function", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "address[]" }] },
  { name: "getControllers", type: "function", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "address[]" }] },
] as const;

const VAULT_ABI = [
  { name: "asset", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { name: "symbol", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { name: "name", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
] as const;

const ERC20_ABI = [
  { name: "symbol", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { name: "decimals", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
] as const;

// ---- exported types (unchanged — consumed by useEulerLendingPositions) ----
export interface EulerVaultInfo {
  address: string;
  name: string;
  symbol: string;
  asset: { address: string; symbol: string; decimals: number };
  supplyApy: number;
  borrowApy: number;
  unreportedRates?: ("supply" | "borrow")[];
}
export interface EulerCollateralPosition { vault: EulerVaultInfo }
export interface EulerPositionGroup {
  subAccount: string;
  isMainAccount: boolean;
  debt: { vault: EulerVaultInfo } | null;
  collaterals: EulerCollateralPosition[];
}
export interface EulerPositionResponse {
  vault: EulerVaultInfo;
  supplyShares: string;
  borrowShares: string;
}

/** EVC sub-accounts: 256 addresses sharing the owner's first 19 bytes, last byte 0x00..0xff. */
function deriveSubAccounts(owner: Address): Address[] {
  const base = (BigInt(owner) >> 8n) << 8n;
  return Array.from({ length: 256 }, (_, i) => getAddress("0x" + (base | BigInt(i)).toString(16).padStart(40, "0")));
}

async function fetchRates(chainId: number, addresses: string[]) {
  try {
    const vaults = await vaultDetails(chainId, addresses, false, AbortSignal.timeout(8_000));
    return new Map(vaults.map(v => [v.address.toLowerCase(), eulerRates(v)]));
  } catch {
    // Position discovery is onchain and remains available during an analytics outage.
    return new Map<string, ReturnType<typeof eulerRates>>();
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId: chainIdStr } = await params;
  const chainId = Number(chainIdStr);
  const searchParams = request.nextUrl.searchParams;
  const forkChainId = chainId === 31337 ? Number(searchParams.get("forkChainId") || "42161") : chainId;
  const userParam = searchParams.get("user");

  const cfg = RPC_ENDPOINTS[forkChainId];
  const evc = EVC_ADDRESSES[forkChainId];
  if (!cfg || !evc) return NextResponse.json({ error: `Chain ${forkChainId} not supported for Euler V2` }, { status: 400 });
  if (!userParam) return NextResponse.json({ error: "Missing user address parameter" }, { status: 400 });

  let user: Address;
  try { user = getAddress(userParam); } catch { return NextResponse.json({ error: "Invalid user address" }, { status: 400 }); }

  try {
    const client = createPublicClient({ chain: cfg.chain, transport: http(chainId === 31337 ? "http://127.0.0.1:8545" : cfg.url, { timeout: 12_000, retryCount: 1 }) }) as PublicClient;
    const subs = deriveSubAccounts(user);

    // 1) EVC discovery — collaterals + controllers per sub-account (multicall).
    const [collRes, ctrlRes] = await Promise.all([
      client.multicall({ contracts: subs.map(s => ({ address: evc, abi: EVC_ABI, functionName: "getCollaterals" as const, args: [s] as const })), allowFailure: true }),
      client.multicall({ contracts: subs.map(s => ({ address: evc, abi: EVC_ABI, functionName: "getControllers" as const, args: [s] as const })), allowFailure: true }),
    ]);

    if (collRes.length !== subs.length || ctrlRes.length !== subs.length ||
      [...collRes, ...ctrlRes].some(result => result.status !== "success" || !Array.isArray(result.result))) {
      throw new Error("Incomplete Euler account discovery");
    }

    interface SubPos { subAccount: Address; collaterals: Address[]; controller: Address | null }
    const subPositions: SubPos[] = [];
    const vaultSet = new Set<string>();
    subs.forEach((s, i) => {
      const collaterals = (collRes[i].status === "success" ? (collRes[i].result as Address[]) : []);
      const controllers = (ctrlRes[i].status === "success" ? (ctrlRes[i].result as Address[]) : []);
      if (collaterals.length === 0 && controllers.length === 0) return;
      collaterals.forEach(v => vaultSet.add(v.toLowerCase()));
      if (controllers[0]) vaultSet.add(controllers[0].toLowerCase());
      subPositions.push({ subAccount: s, collaterals, controller: controllers[0] ?? null });
    });

    if (subPositions.length === 0) return NextResponse.json({ positions: [], positionGroups: [] });

    // 2) On-chain vault metadata (asset/symbol/name) — never depends on the subgraph.
    const vaults = Array.from(vaultSet).map(v => getAddress(v));
    const metaRes = await client.multicall({
      contracts: vaults.flatMap(v => [
        { address: v, abi: VAULT_ABI, functionName: "asset" as const },
        { address: v, abi: VAULT_ABI, functionName: "symbol" as const },
        { address: v, abi: VAULT_ABI, functionName: "name" as const },
      ]),
      allowFailure: true,
    });
    const vaultAsset = new Map<string, Address>();
    const vaultSymbol = new Map<string, string>();
    const vaultName = new Map<string, string>();
    vaults.forEach((v, i) => {
      const a = metaRes[i * 3], s = metaRes[i * 3 + 1], n = metaRes[i * 3 + 2];
      if (a.status !== "success") throw new Error("Euler vault asset unavailable");
      vaultAsset.set(v.toLowerCase(), getAddress(a.result as Address));
      vaultSymbol.set(v.toLowerCase(), s.status === "success" ? (s.result as string) : "?");
      vaultName.set(v.toLowerCase(), n.status === "success" ? (n.result as string) : "Euler Vault");
    });

    // 3) Underlying asset symbol + decimals (multicall).
    const assets = Array.from(new Set(Array.from(vaultAsset.values()).map(a => a.toLowerCase()))).map(a => getAddress(a));
    const assetRes = await client.multicall({
      contracts: assets.flatMap(a => [
        { address: a, abi: ERC20_ABI, functionName: "symbol" as const },
        { address: a, abi: ERC20_ABI, functionName: "decimals" as const },
      ]),
      allowFailure: true,
    });
    const assetSymbol = new Map<string, string>();
    const assetDecimals = new Map<string, number>();
    assets.forEach((a, i) => {
      const s = assetRes[i * 2], d = assetRes[i * 2 + 1];
      assetSymbol.set(a.toLowerCase(), s.status === "success" ? (s.result as string) : "?");
      if (d.status !== "success" || !Number.isInteger(d.result) || Number(d.result) < 0 || Number(d.result) > 255) {
        throw new Error("Euler token decimals unavailable");
      }
      assetDecimals.set(a.toLowerCase(), Number(d.result));
    });

    // 4) Best-effort APY enrichment from the Euler Data API.
    const apy = await fetchRates(forkChainId, vaults.map(v => v.toLowerCase()));

    const buildVaultInfo = (vaultAddr: Address): EulerVaultInfo => {
      const key = vaultAddr.toLowerCase();
      const assetAddr = vaultAsset.get(key)!;
      const akey = assetAddr.toLowerCase();
      const rates = apy.get(key) ?? eulerRates();
      return {
        address: vaultAddr,
        name: vaultName.get(key) ?? "Euler Vault",
        symbol: vaultSymbol.get(key) ?? "?",
        asset: { address: assetAddr, symbol: assetSymbol.get(akey) ?? "?", decimals: assetDecimals.get(akey)! },
        ...rates,
      };
    };

    // 5) Build position groups (1 debt + N collaterals per sub-account) + legacy positions.
    const positionGroups: EulerPositionGroup[] = subPositions
      .map(sp => ({
        subAccount: sp.subAccount,
        isMainAccount: sp.subAccount.toLowerCase() === user.toLowerCase(),
        debt: sp.controller ? { vault: buildVaultInfo(sp.controller) } : null,
        collaterals: sp.collaterals.map(v => ({ vault: buildVaultInfo(v) })),
      }))
      .sort((a, b) => (a.isMainAccount === b.isMainAccount ? a.subAccount.localeCompare(b.subAccount) : a.isMainAccount ? -1 : 1));

    const seen = new Set<string>();
    const positions: EulerPositionResponse[] = [];
    for (const g of positionGroups) {
      for (const c of g.collaterals) {
        if (seen.has(c.vault.address.toLowerCase())) continue;
        seen.add(c.vault.address.toLowerCase());
        positions.push({ vault: c.vault, supplyShares: "1", borrowShares: "0" });
      }
      if (g.debt) {
        const k = g.debt.vault.address.toLowerCase();
        const existing = positions.find(p => p.vault.address.toLowerCase() === k);
        if (existing) existing.borrowShares = "1";
        else { seen.add(k); positions.push({ vault: g.debt.vault, supplyShares: "0", borrowShares: "1" }); }
      }
    }

    return NextResponse.json({ positions, positionGroups });
  } catch {
    return NextResponse.json({ error: "Euler position data unavailable" }, { status: 502 });
  }
}
