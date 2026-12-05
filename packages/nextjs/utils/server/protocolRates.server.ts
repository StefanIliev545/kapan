import { serverAlchemyKey } from "~~/utils/server/alchemy";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { type Abi, type Address, type Chain, createPublicClient, erc20Abi, http, parseAbi, zeroAddress } from "viem";
import { arbitrum, base, linea, mainnet, optimism } from "viem/chains";
import deployments from "~~/contracts/hardhat/deployedContracts";

export type RatesProtocol = "aave" | "spark" | "compound" | "venus";

export interface ProtocolRateRow {
  protocol: RatesProtocol;
  symbol: string;
  tokenAddress: string;
  /** Nominal annual percentages, excluding incentives and external asset yields. */
  supplyApr: number;
  borrowApr: number;
}

export interface ChainRateSnapshot {
  rows: ProtocolRateRow[];
  complete: boolean;
  fetchedAt: string;
}

type ReadResult = Pick<ChainRateSnapshot, "rows" | "complete">;
type Gateway = { address: Address; abi: Abi };
type GatewayName = "AaveGatewayView" | "SparkGatewayView" | "CompoundGatewayView" | "VenusGatewayView";
const gatewayDeployments: Record<number, Partial<Record<GatewayName, Gateway>>> = deployments;
const networks: Record<number, { chain: Chain; alchemyName: string }> = {
  [mainnet.id]: { chain: mainnet, alchemyName: "eth-mainnet" },
  [arbitrum.id]: { chain: arbitrum, alchemyName: "arb-mainnet" },
  [base.id]: { chain: base, alchemyName: "base-mainnet" },
  [optimism.id]: { chain: optimism, alchemyName: "opt-mainnet" },
  [linea.id]: { chain: linea, alchemyName: "linea-mainnet" },
};
const probe = "0x0000000000000000000000000000000000000001";
// A nonzero probe works for gateways whose account math rejects the zero address.
const venusClockAbi = parseAbi([
  "function interestRateModel() view returns (address)",
  "function blocksOrSecondsPerYear() view returns (uint256)",
  "function blocksPerYear() view returns (uint256)",
]);
type Client = ReturnType<typeof createPublicClient>;
const annualize = (rate: bigint, slots: bigint) => Number(rate * slots) / 1e16;

async function readAave(
  client: Client,
  blockNumber: bigint,
  gateway: Gateway,
  protocol: "aave" | "spark",
): Promise<ReadResult> {
  const tokens = (await client.readContract({
    ...gateway,
    blockNumber,
    functionName: "getAllTokensInfo",
    args: [probe],
  })) as { token: Address; symbol: string; supplyRate: bigint; borrowRate: bigint }[];
  return {
    complete: true,
    rows: tokens
      .filter(token => token.token !== zeroAddress)
      .map(token => ({
        protocol,
        symbol: token.symbol,
        tokenAddress: token.token.toLowerCase(),
        supplyApr: Number(token.supplyRate) / 1e25,
        borrowApr: Number(token.borrowRate) / 1e25,
      })),
  };
}

async function readCompound(client: Client, blockNumber: bigint, gateway: Gateway): Promise<ReadResult> {
  const tokens = (await client.readContract({
    ...gateway,
    blockNumber,
    functionName: "allActiveBaseTokens",
  })) as Address[];
  if (!tokens.length) return { rows: [], complete: true };
  const [rates, symbols] = await Promise.all([
    client.multicall({
      blockNumber,
      contracts: tokens.map(token => ({
        ...gateway,
        functionName: "getCompoundData",
        args: [token, probe],
      })),
    }),
    client.multicall({
      blockNumber,
      contracts: tokens.map(address => ({
        address,
        abi: erc20Abi,
        functionName: "symbol" as const,
      })),
    }),
  ]);
  const rows: ProtocolRateRow[] = [];
  tokens.forEach((token, i) => {
    const rate = rates[i];
    const symbol = symbols[i];
    if (rate.status !== "success" || symbol.status !== "success" || !symbol.result) return;
    const [supply, borrow] = rate.result as readonly bigint[];
    rows.push({
      protocol: "compound",
      symbol: symbol.result,
      tokenAddress: token.toLowerCase(),
      supplyApr: annualize(supply, 31536000n),
      borrowApr: annualize(borrow, 31536000n),
    });
  });
  return { rows, complete: rows.length === tokens.length };
}

async function readVenus(client: Client, blockNumber: bigint, gateway: Gateway): Promise<ReadResult> {
  const [vTokens, tokens, symbols] = (await client.readContract({
    ...gateway,
    blockNumber,
    functionName: "getAllVenusMarkets",
  })) as readonly [Address[], Address[], string[], ...unknown[]];
  if (!vTokens.length) return { rows: [], complete: true };
  const [rates, models] = await Promise.all([
    client.readContract({ ...gateway, blockNumber, functionName: "getMarketRates", args: [vTokens] }),
    client.multicall({
      blockNumber,
      contracts: vTokens.map(address => ({
        address,
        abi: venusClockAbi,
        functionName: "interestRateModel" as const,
      })),
    }),
  ]);
  const [, supplyRates, borrowRates] = rates as readonly bigint[][];
  const modelAddresses = [...new Set(models.flatMap(model => (model.status === "success" ? [model.result] : [])))];
  const clocks = new Map<Address, bigint>();
  if (modelAddresses.length) {
    // Older block-based models expose blocksPerYear. Modern models expose their deployed clock mode's slots/year.
    const values = await client.multicall({
      blockNumber,
      contracts: modelAddresses.flatMap(address =>
        (["blocksOrSecondsPerYear", "blocksPerYear"] as const).map(functionName => ({
          address,
          abi: venusClockAbi,
          functionName,
        })),
      ),
    });
    modelAddresses.forEach((address, i) => {
      const modern = values[2 * i];
      const legacy = values[2 * i + 1];
      const slots = modern.status === "success" ? modern.result : legacy.result;
      if (slots && slots > 0n) clocks.set(address, slots);
    });
  }
  const rows: ProtocolRateRow[] = [];
  let complete = true;
  tokens.forEach((token, i) => {
    if (token === zeroAddress) return;
    const model = models[i];
    const slots = model.status === "success" && clocks.get(model.result);
    if (!slots || !symbols[i]) {
      complete = false;
      return;
    }
    rows.push({
      protocol: "venus",
      symbol: symbols[i],
      tokenAddress: token.toLowerCase(),
      supplyApr: annualize(supplyRates[i], slots),
      borrowApr: annualize(borrowRates[i], slots),
    });
  });
  return { rows, complete };
}

async function readSnapshot(chainId: number): Promise<ChainRateSnapshot> {
  const fetchedAt = new Date().toISOString();
  const network = networks[chainId];
  const gateways = gatewayDeployments[chainId];
  if (!network || !gateways) return { rows: [], complete: false, fetchedAt };
  const key = serverAlchemyKey();
  const rpcUrl = key ? `https://${network.alchemyName}.g.alchemy.com/v2/${key}` : undefined;
  const client = createPublicClient({
    chain: network.chain,
    transport: http(rpcUrl, { timeout: 5000, retryCount: 1 }),
  });
  let blockNumber: bigint;
  try {
    blockNumber = await client.getBlockNumber();
  } catch {
    return { rows: [], complete: false, fetchedAt };
  }
  const reads: Promise<ReadResult>[] = [];
  if (gateways.AaveGatewayView) reads.push(readAave(client, blockNumber, gateways.AaveGatewayView, "aave"));
  if (gateways.SparkGatewayView) reads.push(readAave(client, blockNumber, gateways.SparkGatewayView, "spark"));
  if (gateways.CompoundGatewayView) reads.push(readCompound(client, blockNumber, gateways.CompoundGatewayView));
  if (gateways.VenusGatewayView) reads.push(readVenus(client, blockNumber, gateways.VenusGatewayView));
  const results = await Promise.allSettled(reads);
  return {
    rows: results.flatMap(result => (result.status === "fulfilled" ? result.value.rows : [])),
    complete: reads.length > 0 && results.every(result => result.status === "fulfilled" && result.value.complete),
    fetchedAt,
  };
}

// A token page, its chain hub, and the markets API share one chain read per cache window.
export const getChainRateSnapshot = cache(unstable_cache(readSnapshot, ["chain-rate-snapshot-v1"], { revalidate: 60 }));
