import { toEventSelector, type Hex } from "viem";
import { groupOrderLogs, orderManagers } from "./fillEvents";
import { recordOrderTransaction } from "./recordOrderTransactions";
import { orderRpcClient } from "./orderNetwork";

export { orderNetwork } from "./orderNetwork";

export async function syncOrderFills(chainId: number, options: { orderHashes?: Hex[]; blockNumbers?: bigint[] }) {
  const client = orderRpcClient(chainId);
  // Only persist finalized logs. A webhook for a newer block can safely retry.
  const finalized = await client.getBlock({ blockTag: "finalized" });
  if (options.blockNumbers?.some(number => number > finalized.number)) throw new Error("Block awaits finality.");
  const ranges = options.blockNumbers?.map(number => ({ from: number, to: number })) ?? [
    { from: finalized.number > 9999n ? finalized.number - 9999n : 0n, to: finalized.number },
  ];
  let synced = 0;
  for (const { from, to } of ranges) {
    for (let start = from; start <= to; start += 2000n) {
      const end = start + 1999n < to ? start + 1999n : to;
      for (const manager of orderManagers(chainId)) {
        const topics: Hex[][] = [manager.events.map(toEventSelector)];
        if (options.orderHashes) topics.push(options.orderHashes);
        // Topic 1 is the indexed order hash on both generations of the manager.
        const logs = await client.request({ method: "eth_getLogs", params: [{
          address: manager.address, fromBlock: `0x${start.toString(16)}`, toBlock: `0x${end.toString(16)}`, topics,
        }] });
        const changes = groupOrderLogs(chainId, logs.map(log => ({
          ...log, logIndex: log.logIndex === null ? null : Number(log.logIndex),
        })));
        for (const change of changes) synced += await recordOrderTransaction(chainId, change);
      }
    }
  }
  return synced;
}
