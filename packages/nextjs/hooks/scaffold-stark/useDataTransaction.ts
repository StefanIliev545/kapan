import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTargetNetwork } from "./useTargetNetwork";
import { RpcProvider } from "starknet";
import { fetchTokenPrices } from "~~/hooks/useTokenPrice";

type BlockWithReceipts = Awaited<ReturnType<RpcProvider["getBlockWithReceipts"]>>;

async function getAverageFeeUSD(transactions: BlockWithReceipts["transactions"]): Promise<string | null> {
  if (!transactions.length) return "0.0000";
  const totals = { eth: 0n, strk: 0n };
  for (const { receipt } of transactions) {
    const fee = receipt.actual_fee;
    if (fee.unit === "FRI") totals.strk += BigInt(fee.amount);
    else if (fee.unit === "WEI") totals.eth += BigInt(fee.amount);
    else return null;
  }
  const charged = (["eth", "strk"] as const).filter(token => totals[token] > 0n);
  if (!charged.length) return "0.0000";
  try {
    const prices = await fetchTokenPrices(charged);
    if (charged.some(token => !Number.isFinite(prices[token]) || prices[token] <= 0)) return null;
    const dollars = charged.reduce((sum, token) => sum + (Number(totals[token]) / 1e18) * prices[token], 0);
    return (dollars / transactions.length).toFixed(4);
  } catch {
    return null;
  }
}

async function readBlock(provider: RpcProvider, blockNumber: number) {
  const [block, previous] = await Promise.all([
    provider.getBlockWithReceipts(blockNumber),
    blockNumber > 0 ? provider.getBlock(blockNumber - 1) : null,
  ]);
  if (block.block_hash === undefined) throw new Error("Block has not been confirmed");
  const timeDiff = previous ? block.timestamp - previous.timestamp : null;
  const blockTransactions = block.transactions.map(({ receipt }) => receipt.transaction_hash);
  return {
    transaction: blockTransactions.length,
    blockStatus: block.status,
    blockNumber,
    blockHash: block.block_hash,
    blockVersion: block.starknet_version,
    blockTimestamp: block.timestamp,
    blockTransactions,
    parentBlockHash: block.parent_hash,
    totalTransactions: blockTransactions.length,
    tps: timeDiff !== null && timeDiff > 0 ? blockTransactions.length / timeDiff : null,
    gasprice: block.l1_gas_price.price_in_wei,
    gaspricefri: block.l1_gas_price.price_in_fri,
    timeDiff,
    averageFeeUSD: await getAverageFeeUSD(block.transactions),
  };
}

export const useDataTransaction = (blockNumber: number) => {
  const { targetNetwork } = useTargetNetwork();
  const rpcUrl = targetNetwork.rpcUrls.public.http[0];
  const provider = useMemo(() => new RpcProvider({ nodeUrl: rpcUrl }), [rpcUrl]);
  const [blockData, setBlockData] = useState<Awaited<ReturnType<typeof readBlock>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEnabled, setIsEnabled] = useState(true);
  const request = useRef(0);

  const refetch = useCallback(async () => {
    const id = ++request.current;
    setError(null);
    try {
      const block = await readBlock(provider, blockNumber);
      if (id === request.current) setBlockData(block);
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : "Failed to fetch block data");
    }
  }, [provider, blockNumber]);

  useEffect(() => {
    setBlockData(null);
    setError(null);
  }, [provider, blockNumber]);

  useEffect(() => {
    if (isEnabled) void refetch();
    return () => {
      request.current += 1;
    };
  }, [refetch, isEnabled]);

  return { blockData, error, refetch, isEnabled, toggleFetching: () => setIsEnabled(value => !value) };
};
