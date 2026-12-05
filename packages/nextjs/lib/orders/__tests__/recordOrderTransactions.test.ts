import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { orderFills, orders } from "../../db/schema";
import { recordOrderTransaction } from "../recordOrderTransactions";
import type { OrderTransaction } from "../fillEvents";

const transaction = vi.hoisted(() => vi.fn());
vi.mock("../../db", async () => ({ ...await import("../../db/schema"), getDb: () => ({ transaction }) }));
let fillRows: { fillSellAmount: string; fillBuyAmount: string }[];
let order: { id: string; status: string; filledSellAmount: string; filledBuyAmount: string; };
const locked = vi.fn();
const orderFilter = vi.fn();
const change: OrderTransaction = { hash: "0xaa", orderHash: "0xbb", sold: 1n, bought: 2n, hasFill: true };

beforeEach(() => {
  vi.clearAllMocks();
  fillRows = [];
  order = { id: "x", status: "pending", filledSellAmount: "0", filledBuyAmount: "0" };
  transaction.mockImplementation(async callback => callback({
    select: () => ({ from: (table: typeof orders | typeof orderFills) => ({
      where: (where: SQL) => {
        if (table === orderFills) return fillRows;
        orderFilter(new PgDialect().sqlToQuery(where).params);
        return { orderBy: () => ({ for: (lock: string) => { locked(lock); return [order]; } }) };
      },
    }) }),
    insert: () => ({ values: (fill: typeof fillRows[number]) => { fillRows.push(fill); } }),
    delete: () => ({ where: () => { fillRows = []; } }),
    update: () => ({ set: (fields: typeof order) => ({ where: () => Object.assign(order, fields) }) }),
  }));
});

it("locks the chain-scoped order, records a fill once, and preserves terminal status on older deliveries", async () => {
  expect(await recordOrderTransaction(8453, change)).toBe(1);
  expect(orderFilter).toHaveBeenCalledWith([8453, "0xbb"]);
  expect(locked).toHaveBeenCalledWith("update");
  expect(await recordOrderTransaction(8453, change)).toBe(0);
  expect(fillRows).toHaveLength(1);
  expect(order).toMatchObject({ filledSellAmount: "1", filledBuyAmount: "2", status: "partially_filled" });
  expect(await recordOrderTransaction(8453, { ...change, hasFill: false, sold: 0n, bought: 0n, status: "filled" })).toBe(1);
  expect(await recordOrderTransaction(8453, change)).toBe(0);
  expect(order.status).toBe("filled");
});

it("reconciles an older partially recorded transaction by its difference", async () => {
  fillRows = [{ fillSellAmount: "2", fillBuyAmount: "3" }];
  order = { ...order, status: "partially_filled", filledSellAmount: "12", filledBuyAmount: "20" };
  expect(await recordOrderTransaction(8453, { ...change, sold: 4n, bought: 5n })).toBe(1);
  expect(fillRows).toHaveLength(1);
  expect(order).toMatchObject({ filledSellAmount: "14", filledBuyAmount: "22" });
});
