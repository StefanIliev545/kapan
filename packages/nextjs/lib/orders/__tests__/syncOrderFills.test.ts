import { beforeEach, expect, it, vi } from "vitest";
import { syncOrderFills } from "../syncOrderFills";
import { orderManagers } from "../fillEvents";
import { recordOrderTransaction } from "../recordOrderTransactions";

const chain = vi.hoisted(() => ({ getBlock: vi.fn(), request: vi.fn() }));
vi.mock("../orderNetwork", () => ({ orderRpcClient: () => chain, orderNetwork: vi.fn() }));
vi.mock("../recordOrderTransactions", () => ({ recordOrderTransaction: vi.fn() }));
const orderHash = "0xaa" as const;
beforeEach(() => {
  vi.clearAllMocks();
  chain.getBlock.mockResolvedValue({ number: 12_000n });
  chain.request.mockResolvedValue([]);
});

it("limits wallet reconciliation to 10,000 finalized blocks and filters by deployed managers and order hashes", async () => {
  await expect(syncOrderFills(8453, { orderHashes: [orderHash] })).resolves.toBe(0);
  expect(chain.getBlock).toHaveBeenCalledExactlyOnceWith({ blockTag: "finalized" });
  expect(chain.request).toHaveBeenCalledTimes(10);
  const addresses = orderManagers(8453).map(manager => manager.address);
  const ranges = new Set<string>();
  for (const [request] of chain.request.mock.calls) {
    const filter = request.params[0];
    expect(addresses).toContain(filter.address);
    expect(filter.topics[1]).toEqual([orderHash]);
    const start = BigInt(filter.fromBlock);
    const end = BigInt(filter.toBlock);
    expect(start >= 2001n && end <= 12000n && end - start === 1999n).toBe(true);
    ranges.add(`${start}-${end}`);
  }
  expect(ranges.size).toBe(5);
  expect(recordOrderTransaction).not.toHaveBeenCalled();
});

it("only reads the notified block and asks for a retry before finality", async () => {
  await expect(syncOrderFills(8453, { blockNumbers: [12_001n] })).rejects.toThrow("finality");
  expect(chain.request).not.toHaveBeenCalled();
  await syncOrderFills(8453, { blockNumbers: [12n] });
  expect(chain.request).toHaveBeenCalledTimes(2);
  expect(chain.request.mock.calls[0][0].params[0]).toMatchObject({ fromBlock: "0xc", toBlock: "0xc" });
});
