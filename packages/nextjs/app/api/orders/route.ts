import type { NextRequest } from "next/server";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb, orders } from "~~/lib/db";
import { OrderVerificationError, orderClaim, verifyOrder, walletAddress } from "~~/lib/orders/verifiedOrder";

/**
 * GET /api/orders?wallet=0x...&chainId=1
 * Fetches order history for a wallet address.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");
  const chainId = searchParams.get("chainId");

  const address = walletAddress.safeParse(wallet);
  if (!address.success || (chainId !== null && (!/^[1-9]\d{0,9}$/.test(chainId) || Number(chainId) > 2147483647))) {
    return Response.json({ error: "Supply a wallet address and a valid chain ID." }, { status: 400 });
  }
  try {
    const conditions = [eq(orders.userAddress, address.data)];

    if (chainId) {
      conditions.push(eq(orders.chainId, Number.parseInt(chainId, 10)));
    }

    const userOrders = await getDb()
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt))
      .limit(100);

    return Response.json({ orders: userOrders }, { status: 200 });
  } catch (error) {
    console.error("Error fetching orders:", error);
    return Response.json({ error: "Failed to fetch orders" }, { status: 500 });
  }
}

const responseFields = { id: orders.id, createdAt: orders.createdAt };

export async function POST(req: Request) {
  const input = orderClaim.safeParse(await req.json().catch(() => null));
  if (!input.success) return Response.json({ error: "Invalid order details." }, { status: 400 });
  const claim = input.data;
  let verified: Awaited<ReturnType<typeof verifyOrder>>;
  try {
    verified = await verifyOrder(claim);
  } catch (error) {
    if (error instanceof OrderVerificationError)
      return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Order verification is temporarily unavailable." }, { status: 503 });
  }

  try {
    const db = getDb();
    const persist = async (orderUid: string) => {
      const [inserted] = await db
        .insert(orders)
        .values({
          ...verified,
          orderUid,
          chainId: claim.chainId,
          // Bounded client labels are for display only. Verification uses token addresses and chain data.
          orderType: claim.orderType,
          protocol: claim.protocol,
          sellTokenSymbol: claim.sellTokenSymbol,
          buyTokenSymbol: claim.buyTokenSymbol,
        })
        .onConflictDoNothing({ target: orders.orderUid })
        .returning(responseFields);
      if (inserted)
        return Response.json({ success: true, orderId: inserted.id, createdAt: inserted.createdAt }, { status: 201 });

      // Recover matching records while preserving their fills, status and display labels on retries.
      const [existing] = await db
        .update(orders)
        .set({
          orderHash: verified.orderHash,
          salt: verified.salt,
          buyToken: verified.buyToken,
          sellToken: verified.sellToken,
          buyAmount: verified.buyAmount,
          sellAmount: verified.sellAmount,
        })
        .where(
          and(
            eq(orders.orderUid, orderUid),
            eq(orders.chainId, claim.chainId),
            sql`lower(${orders.userAddress}) = ${verified.userAddress}`,
            or(isNull(orders.orderHash), sql`lower(${orders.orderHash}) = ${verified.orderHash}`),
            or(isNull(orders.salt), sql`lower(${orders.salt}) = ${verified.salt}`),
          ),
        )
        .returning(responseFields);
      if (existing) return Response.json({ success: true, orderId: existing.id, createdAt: existing.createdAt });
    };
    const legacy = await persist(claim.orderUid);
    if (legacy) return legacy;

    // Historical identifiers are raw salts. The deployed manager only requires uniqueness per owner and chain.
    const [owner] = await db
      .select({ address: orders.userAddress, chainId: orders.chainId })
      .from(orders)
      .where(eq(orders.orderUid, claim.orderUid))
      .limit(1);
    if (owner && (owner.chainId !== claim.chainId || owner.address.toLowerCase() !== verified.userAddress)) {
      const scoped = await persist(`${claim.chainId}:${verified.userAddress}:${claim.orderUid}`);
      if (scoped) return scoped;
    }
    return Response.json({ error: "This order identifier belongs to another order." }, { status: 409 });
  } catch {
    return Response.json({ error: "Order history is temporarily unavailable." }, { status: 503 });
  }
}
