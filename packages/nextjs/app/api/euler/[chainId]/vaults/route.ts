import { NextRequest, NextResponse } from "next/server";
import {
  type EulerVaultData,
  allVaults,
  eulerRates,
  isVaultAddress,
  knownVaults,
  vaultDetails,
} from "../../vaultData.server";
import { decodeAbiParameters, formatUnits, isHex, maxUint256 } from "viem";
import { serverAlchemyKey } from "~~/utils/server/alchemy";

const ALCHEMY = serverAlchemyKey();
const RPC_ENDPOINTS: Record<number, string> = {
  1: ALCHEMY ? `https://eth-mainnet.g.alchemy.com/v2/${ALCHEMY}` : "https://eth.llamarpc.com",
  10: ALCHEMY ? `https://opt-mainnet.g.alchemy.com/v2/${ALCHEMY}` : "https://mainnet.optimism.io",
  130: "https://mainnet.unichain.org",
  8453: ALCHEMY ? `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY}` : "https://mainnet.base.org",
  9745: "https://rpc.plasma.io/l2",
  42161: ALCHEMY ? `https://arb-mainnet.g.alchemy.com/v2/${ALCHEMY}` : "https://arb1.arbitrum.io/rpc",
  59144: ALCHEMY ? `https://linea-mainnet.g.alchemy.com/v2/${ALCHEMY}` : "https://rpc.linea.build",
  31337: "http://127.0.0.1:8545", // Hardhat local node
};

export interface CollateralInfo {
  vaultAddress: string;
  vaultSymbol: string;
  tokenSymbol: string; // Extracted from vault symbol (e.g., "eWETH-1" -> "WETH")
  tokenAddress: string; // Underlying asset address of the collateral vault
  decimals: number; // Underlying asset decimals — lets consumers (e.g. collateral-swap targets)
  // resolve a vault WITHOUT looking it up in the (curated) top-level vault list, which omits
  // un-verified-but-accepted collaterals like PT vaults. See useEulerCollateralSwapVaults.
}

export interface EulerVaultResponse {
  id: string;
  address: string;
  name: string;
  symbol: string;
  asset: {
    address: string;
    symbol: string;
    decimals: number;
  };
  totalSupply: string;
  totalBorrows: string;
  /** Borrow cap in human-readable units (null = no cap) */
  borrowCap: string | null;
  /** Available borrow capacity = borrowCap - totalBorrows (null = unlimited) */
  availableBorrowCapacity: string | null;
  supplyApy: number;
  borrowApy: number;
  /** Older consumers use zero as a fallback. The directory uses these flags to show missing quotes. */
  unreportedRates?: ("supply" | "borrow")[];
  utilization: number;
  collateralCount: number;
  collaterals: CollateralInfo[];
  creator: string;
}

// LTVList function selector: 0x6a16ef84 - returns address[] of collaterals with LTV > 0
const LTV_LIST_SELECTOR = "0x6a16ef84";

/** Decode an ABI-encoded address[] from a raw hex RPC result. */
function decodeAddressArray(result: unknown): string[] {
  if (!isHex(result)) throw new Error("Invalid Euler RPC result");
  const [addresses] = decodeAbiParameters([{ type: "address[]" }], result);
  return addresses.map(address => address.toLowerCase());
}

/**
 * Get valid collaterals for multiple vaults using LTVList() calls.
 * LTVList() returns all collaterals with configured (non-zero) LTV.
 * Returns a Set of "vaultAddr:collateralAddr" pairs.
 */
async function getValidCollaterals(
  chainId: number,
  vaultAddresses: string[],
  signal: AbortSignal,
): Promise<Set<string>> {
  const rpcUrl = RPC_ENDPOINTS[chainId];
  if (!rpcUrl || vaultAddresses.length === 0) {
    return new Set();
  }

  const validPairs = new Set<string>();
  const BATCH_SIZE = 20;

  for (let i = 0; i < vaultAddresses.length; i += BATCH_SIZE) {
    const batch = vaultAddresses.slice(i, i + BATCH_SIZE);
    const calls = batch.map((vaultAddr, idx) => ({
      jsonrpc: "2.0",
      method: "eth_call",
      params: [{ to: vaultAddr, data: LTV_LIST_SELECTOR }, "latest"],
      id: i + idx,
    }));

    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(calls),
      signal,
    });
    if (!response.ok) throw new Error("Euler collateral RPC unavailable");
    const results = await response.json();
    if (!Array.isArray(results)) throw new Error("Invalid Euler collateral RPC response");
    const byId = new Map(results.map(result => [result?.id, result]));
    for (const call of calls) {
      const result = byId.get(call.id);
      if (!result || result.error) throw new Error("Incomplete Euler collateral RPC response");
      for (const collateral of decodeAddressArray(result.result)) {
        validPairs.add(`${vaultAddresses[call.id].toLowerCase()}:${collateral}`);
      }
    }
  }

  return validPairs;
}

function rawUnits(value: unknown): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("Missing Euler raw amount");
  return BigInt(value);
}

function validDecimals(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255;
}

function normalize(vault: EulerVaultData, validPairs: Set<string>): EulerVaultResponse {
  if (
    !isVaultAddress(vault.asset?.address) ||
    !validDecimals(vault.asset.decimals) ||
    !Array.isArray(vault.collaterals)
  ) {
    throw new Error("Missing Euler vault metadata");
  }
  const id = vault.address.toLowerCase();
  const decimals = vault.asset.decimals;
  const total = rawUnits(vault.totalAssets);
  const borrowed = rawUnits(vault.totalBorrows);
  const cap = rawUnits(vault.borrowCap);
  const collaterals: CollateralInfo[] = [];
  for (const c of vault.collaterals) {
    if (!isVaultAddress(c.collateral) || rawUnits(c.borrowLTV) === 0n) continue;
    const address = c.collateral.toLowerCase();
    if (!validPairs.has(`${id}:${address}`)) continue;
    if (!isVaultAddress(c.asset) || !validDecimals(c.assetDecimals))
      throw new Error("Invalid Euler collateral metadata");
    collaterals.push({
      vaultAddress: address,
      vaultSymbol: c.collateralSymbol || "?",
      tokenSymbol: c.assetSymbol || "?",
      tokenAddress: c.asset.toLowerCase(),
      decimals: c.assetDecimals,
    });
  }
  return {
    id,
    address: id,
    name: vault.name || "Euler Vault",
    symbol: vault.symbol || "?",
    asset: { address: vault.asset.address.toLowerCase(), symbol: vault.asset.symbol || "?", decimals },
    totalSupply: formatUnits(total, decimals),
    totalBorrows: formatUnits(borrowed, decimals),
    borrowCap: cap === maxUint256 ? null : formatUnits(cap, decimals),
    availableBorrowCapacity: cap === maxUint256 ? null : formatUnits(cap > borrowed ? cap - borrowed : 0n, decimals),
    utilization: total === 0n ? 0 : Number(borrowed) / Number(total),
    ...eulerRates(vault),
    collaterals,
    collateralCount: collaterals.length,
    creator: vault.creator || "",
  };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId: rawChain } = await params;
  const query = request.nextUrl.searchParams;
  const chainId = Number(rawChain);
  const sourceChain = chainId === 31337 ? Number(query.get("forkChainId") || "42161") : chainId;
  const first = Math.min(Number(query.get("first") ?? 100), 500);
  const skip = Number(query.get("skip") ?? 0);
  if (
    !/^\d+$/.test(rawChain) ||
    !RPC_ENDPOINTS[sourceChain] ||
    sourceChain === 31337 ||
    !Number.isSafeInteger(first) ||
    first < 1 ||
    !Number.isSafeInteger(skip) ||
    skip < 0
  ) {
    return NextResponse.json({ error: "Invalid Euler vault query" }, { status: 400 });
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
  try {
    const addresses =
      query.get("includeUnverified") === "true"
        ? await allVaults(sourceChain, first, skip, signal)
        : (await knownVaults(sourceChain, signal)).slice(skip, skip + first);
    const vaults = (await vaultDetails(sourceChain, addresses, true, signal)).filter(v => rawUnits(v.totalAssets) > 0n);
    const pairs = await getValidCollaterals(
      chainId,
      vaults.map(v => v.address.toLowerCase()),
      signal,
    );
    const search = query.get("search")?.toLowerCase();
    const matches = vaults
      .map(v => normalize(v, pairs))
      .filter(v => !search || [v.name, v.symbol, v.asset.symbol].some(text => text.toLowerCase().includes(search)));
    return NextResponse.json({ vaults: matches.sort((a, b) => Number(b.totalSupply) - Number(a.totalSupply)) });
  } catch {
    return NextResponse.json({ error: "Euler vault data unavailable" }, { status: 502 });
  }
}
