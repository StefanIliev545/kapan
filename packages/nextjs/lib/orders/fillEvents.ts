import { decodeEventLog, parseAbiItem, type Address, type Hex } from "viem";
import { getContractAddress } from "../../utils/constants/contracts";

const LEGACY_EVENTS = [
  parseAbiItem("event ChunkExecuted(bytes32 indexed orderHash, uint256 chunkIndex, uint256 sellAmount, uint256 buyAmount)"),
  parseAbiItem("event OrderCompleted(bytes32 indexed orderHash, address indexed user, uint256 totalExecuted)"),
  parseAbiItem("event OrderCancelled(bytes32 indexed orderHash, address indexed user)"),
] as const;
const CONDITIONAL_EVENTS = [
  parseAbiItem("event TriggerExecuted(bytes32 indexed orderHash, uint256 iteration, uint256 sellAmount, uint256 buyAmount)"),
  parseAbiItem("event ConditionalOrderCompleted(bytes32 indexed orderHash, address indexed user, uint256 iterations)"),
  parseAbiItem("event ConditionalOrderCancelled(bytes32 indexed orderHash, address indexed user)"),
] as const;

export function orderManagers(chainId: number) {
  const managers = [
    { address: getContractAddress(chainId, "KapanOrderManager"), events: LEGACY_EVENTS },
    { address: getContractAddress(chainId, "KapanConditionalOrderManager"), events: CONDITIONAL_EVENTS },
  ];
  return managers.filter((manager): manager is typeof manager & { address: Address } => !!manager.address);
}

interface OrderLog {
  address: Address;
  data: Hex;
  topics: [] | [Hex, ...Hex[]];
  transactionHash: Hex | null;
  logIndex: number | null;
  removed: boolean;
}

export interface OrderTransaction {
  hash: Hex;
  orderHash: Hex;
  sold: bigint;
  bought: bigint;
  hasFill: boolean;
  status?: "filled" | "cancelled";
}

// The existing database represents a fill by order and transaction. A single
// settlement can contain more than one execution of the same order.
export function groupOrderLogs(chainId: number, logs: OrderLog[]): OrderTransaction[] {
  const managers = orderManagers(chainId);
  const transactions = new Map<string, OrderTransaction>();
  const seen = new Set<string>();
  for (const log of logs) {
    if (log.removed || !log.transactionHash || log.logIndex === null) continue;
    const manager = managers.find(item => item.address.toLowerCase() === log.address.toLowerCase());
    if (!manager) continue;
    const logId = `${log.transactionHash}:${log.logIndex}`;
    if (seen.has(logId)) continue;
    seen.add(logId);
    // Each log query filters for these topics at the corresponding manager.
    const decoded = decodeEventLog({ abi: manager.events, topics: log.topics, data: log.data });
    const orderHash = decoded.args.orderHash;
    const key = `${orderHash}:${log.transactionHash}`;
    const transaction: OrderTransaction = transactions.get(key) ?? {
      orderHash, hash: log.transactionHash, sold: 0n, bought: 0n, hasFill: false,
    };
    if (decoded.eventName === "ChunkExecuted" || decoded.eventName === "TriggerExecuted") {
      transaction.hasFill = true;
      transaction.sold += decoded.args.sellAmount;
      transaction.bought += decoded.args.buyAmount;
    } else {
      transaction.status = decoded.eventName.endsWith("Completed") ? "filled" : "cancelled";
    }
    transactions.set(key, transaction);
  }
  return [...transactions.values()];
}
