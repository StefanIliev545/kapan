import { formatUnits } from "viem";
import { and, eq, sql } from "drizzle-orm";
import { getDb, orderFills, orders } from "../db";
import type { OrderTransaction } from "./fillEvents";

export async function recordOrderTransaction(chainId: number, change: OrderTransaction): Promise<number> {
  return getDb().transaction(async tx => {
    const matches = await tx.select().from(orders).where(and(
      eq(orders.chainId, chainId),
      sql`lower(${orders.orderHash}) = ${change.orderHash.toLowerCase()}`,
    )).orderBy(orders.id).for("update");
    let changed = 0;
    for (const order of matches) {
      // The order row lock serializes syncs and webhook retries for this order.
      const existing = change.hasFill ? await tx.select().from(orderFills).where(and(
        eq(orderFills.orderId, order.id),
        sql`lower(${orderFills.txHash}) = ${change.hash.toLowerCase()}`,
      )) : [];
      const oldSold = existing.reduce((sum, fill) => sum + BigInt(fill.fillSellAmount), 0n);
      const oldBought = existing.reduce((sum, fill) => sum + BigInt(fill.fillBuyAmount), 0n);
      const soldDelta = change.sold - oldSold;
      const boughtDelta = change.bought - oldBought;
      const status = change.status ?? (
        change.hasFill && (order.status === "pending" || order.status === "open") ? "partially_filled" : order.status
      );
      const fillChanged = change.hasFill && (!existing.length || soldDelta !== 0n || boughtDelta !== 0n);
      if (!fillChanged && status === order.status) continue;

      if (fillChanged) {
        const scaledPrice = change.sold > 0n ? change.bought * 10n ** 18n / change.sold : null;
        const values = {
          orderId: order.id, txHash: change.hash,
          fillSellAmount: change.sold.toString(), fillBuyAmount: change.bought.toString(),
          // The schema stores a decimal ratio of raw token amounts.
          executionPrice: scaledPrice !== null && scaledPrice < 10n ** 38n ? formatUnits(scaledPrice, 18) : null,
        };
        if (existing.length) {
          await tx.delete(orderFills).where(and(eq(orderFills.orderId, order.id),
            sql`lower(${orderFills.txHash}) = ${change.hash.toLowerCase()}`));
        }
        await tx.insert(orderFills).values(values);
      }
      await tx.update(orders).set({
        filledSellAmount: (BigInt(order.filledSellAmount ?? "0") + soldDelta).toString(),
        filledBuyAmount: (BigInt(order.filledBuyAmount ?? "0") + boughtDelta).toString(),
        status, updatedAt: new Date(),
      }).where(eq(orders.id, order.id));
      changed++;
    }
    return changed;
  });
}
