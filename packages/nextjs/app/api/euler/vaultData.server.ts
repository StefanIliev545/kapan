const BASE = "https://v3.euler.finance/v3/evk/vaults";
const addressRegex = /^0x[0-9a-f]{40}$/i;
export const isVaultAddress = (value: unknown): value is string =>
  typeof value === "string" && addressRegex.test(value);

export interface EulerVaultData {
  chainId: number;
  address: string;
  name: string;
  symbol: string;
  asset: { address: string; symbol: string; decimals: number };
  totalAssets: string;
  totalBorrows: string;
  borrowCap: string;
  supplyApy?: number | null;
  borrowApy?: number | null;
  creator?: string;
  collaterals?: {
    collateral: string;
    collateralSymbol: string;
    asset: string;
    assetSymbol: string;
    assetDecimals: number;
    borrowLTV: string;
  }[];
}

async function eulerJson(url: string | URL, signal: AbortSignal, body?: object) {
  const res = await fetch(url, {
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal,
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new Error("Euler data service unavailable");
  const data = await res.json();
  if (!data || typeof data !== "object" || Array.isArray(data) || data.error) throw new Error("Invalid Euler data");
  return data;
}

/** Euler publishes current known-vault metadata here, including vault family and deprecation status. */
export async function knownVaults(chainId: number, signal: AbortSignal) {
  const data = await eulerJson(`https://app.euler.finance/api/public/metadata?chainId=${chainId}`, signal);
  const addresses: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (["countryCode", "isProxyOrVpn", "is_vpn"].includes(key)) continue;
    if (!isVaultAddress(key) || !value || typeof value !== "object" || !("type" in value)) {
      throw new Error("Invalid Euler known-vault metadata");
    }
    const meta = value as { type: string; deprecated?: boolean };
    if (meta.type === "evk" && !meta.deprecated) addresses.push(key.toLowerCase());
  }
  return addresses;
}

export async function allVaults(chainId: number, first: number, skip: number, signal: AbortSignal) {
  const addresses: string[] = [];
  while (addresses.length < first) {
    const limit = Math.min(100, first - addresses.length);
    const params = new URLSearchParams({
      chainId: String(chainId),
      limit: String(limit),
      offset: String(skip + addresses.length),
      visibility: "visible,warning,hidden,pending_review",
    });
    const page = await eulerJson(`${BASE}?${params}`, signal);
    if (
      !Array.isArray(page.data) ||
      page.data.some((v: EulerVaultData) => v?.chainId !== chainId || !isVaultAddress(v.address))
    ) {
      throw new Error("Invalid Euler vault list");
    }
    addresses.push(...page.data.map((v: EulerVaultData) => v.address.toLowerCase()));
    if (page.data.length < limit) break;
  }
  return addresses;
}

export async function vaultDetails(
  chainId: number,
  addresses: string[],
  collaterals: boolean,
  signal: AbortSignal,
): Promise<EulerVaultData[]> {
  if (!addresses.length) return [];
  const requested = new Set(addresses.map(a => a.toLowerCase()));
  const data = await eulerJson(`${BASE}/batch`, signal, {
    chainId,
    addresses: [...requested],
    ...(collaterals && { include: ["collaterals"] }),
  });
  if (!Array.isArray(data.data)) throw new Error("Invalid Euler vault detail response");
  for (const v of data.data) {
    if (v?.chainId !== chainId || !isVaultAddress(v.address) || !requested.delete(v.address.toLowerCase())) {
      throw new Error("Euler vault detail mismatch");
    }
  }
  if (requested.size > 0) throw new Error("Incomplete Euler vault data");
  return data.data;
}

export function eulerRates(vault?: Pick<EulerVaultData, "supplyApy" | "borrowApy">) {
  // The public v3 API returns percent numbers; existing consumers expect a decimal ratio.
  const rate = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value / 100 : undefined);
  const supply = rate(vault?.supplyApy);
  const borrow = rate(vault?.borrowApy);
  const unreportedRates: ("supply" | "borrow")[] = [];
  if (supply === undefined) unreportedRates.push("supply");
  if (borrow === undefined) unreportedRates.push("borrow");
  return { supplyApy: supply ?? 0, borrowApy: borrow ?? 0, ...(unreportedRates.length ? { unreportedRates } : {}) };
}
