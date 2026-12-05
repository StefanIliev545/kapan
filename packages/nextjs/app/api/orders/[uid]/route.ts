import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, orders, orderFills } from "~~/lib/db";

interface RouteParams {
  params: Promise<{ uid: string }>;
}

/**
 * GET /api/orders/[uid]
 * Fetches a single order with its fills.
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { uid } = await params;

  try {
    const [order] = await getDb()
      .select()
      .from(orders)
      .where(eq(orders.orderUid, uid))
      .limit(1);

    if (!order) {
      return Response.json({ error: "Order not found" }, { status: 404 });
    }

    // Get fills for this order
    const fills = await getDb()
      .select()
      .from(orderFills)
      .where(eq(orderFills.orderId, order.id));

    return Response.json({ order, fills }, { status: 200 });
  } catch (error) {
    console.error("Error fetching order:", error);
    return Response.json({ error: "Failed to fetch order" }, { status: 500 });
  }
}
