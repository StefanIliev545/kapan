import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { orderNetwork, syncOrderFills } from "~~/lib/orders/syncOrderFills";

const networkIds: Record<string, number> = {
  ETH_MAINNET: 1, ARB_MAINNET: 42161, BASE_MAINNET: 8453, OPT_MAINNET: 10, LINEA_MAINNET: 59144,
};
const height = z.union([
  z.number().int().nonnegative().safe(),
  z.string().regex(/^(?:0x[0-9a-f]{1,16}|\d{1,20})$/i),
]).transform(value => BigInt(value));
const custom = z.object({
  type: z.literal("GRAPHQL"),
  event: z.object({ data: z.object({ block: z.object({ number: height, logs: z.array(z.unknown()) }) }) }),
});
const activity = z.object({
  type: z.literal("ADDRESS_ACTIVITY"),
  event: z.object({
    network: z.string(),
    activity: z.array(z.object({ blockNum: height })).max(1000),
  }),
});

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > 1024 * 1024) return new Response(null, { status: 413 });
  const raw = await req.text();
  if (Buffer.byteLength(raw) > 1024 * 1024) return new Response(null, { status: 413 });

  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const parsed = z.discriminatedUnion("type", [custom, activity]).safeParse(payload);
  if (!parsed.success) return new Response(null, { status: 400 });
  const delivery = parsed.data;
  const requestedChain = new URL(req.url).searchParams.get("chainId");
  const chainId = delivery.type === "GRAPHQL" ? Number(requestedChain) : networkIds[delivery.event.network];
  if (!orderNetwork(chainId) || (requestedChain !== null && Number(requestedChain) !== chainId)) {
    return Response.json({ error: "Unsupported network." }, { status: 400 });
  }
  // Each Alchemy subscription has its own signing key. Keep the original key
  // as a fallback for existing deployments with a single subscription.
  const key = process.env[`ALCHEMY_WEBHOOK_SIGNING_KEY_${chainId}`] || process.env.ALCHEMY_WEBHOOK_SIGNING_KEY;
  if (!key) return Response.json({ error: "Webhook signing is not configured." }, { status: 503 });
  const signature = req.headers.get("x-alchemy-signature");
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)
    || !timingSafeEqual(Buffer.from(signature, "hex"), createHmac("sha256", key).update(raw).digest())) {
    return new Response(null, { status: 401 });
  }

  if (delivery.type === "GRAPHQL" && !delivery.event.data.block.logs.length) return Response.json({ processed: 0 });
  const blockNumbers = delivery.type === "GRAPHQL" ? [delivery.event.data.block.number]
    : [...new Set(delivery.event.activity.map(item => item.blockNum))];
  if (blockNumbers.length > 50) return new Response(null, { status: 413 });
  try {
    // The signed notification provides block heights. Amounts and order status
    // are always read from finalized manager logs at those heights.
    const processed = blockNumbers.length ? await syncOrderFills(chainId, { blockNumbers }) : 0;
    return Response.json({ processed });
  } catch {
    return Response.json({ error: "Finalized order data is not available yet." }, {
      status: 503, headers: { "Retry-After": "60" },
    });
  }
}

export function GET() {
  return Response.json({ status: "ok", message: "Order fill webhook endpoint" });
}
