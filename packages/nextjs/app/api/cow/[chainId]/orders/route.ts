import type { NextRequest } from "next/server";
import { type Params, address, failure, forward, orderbook, uid } from "../../orderbook.server";
import { z } from "zod";

export async function POST(request: NextRequest, { params }: Params) {
  const api = orderbook((await params).chainId);
  if (!api) return failure("Unsupported chain");
  const body = z.record(z.unknown()).safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("Invalid order body");
  return forward(`${api}/api/v1/orders`, request, data => uid.safeParse(data).data, body.data);
}

export async function GET(request: NextRequest, { params }: Params) {
  const api = orderbook((await params).chainId);
  if (!api) return failure("Unsupported chain");
  const query = request.nextUrl.searchParams;
  if (query.has("uid")) {
    const id = uid.safeParse(query.get("uid"));
    if (!id.success) return failure("Invalid order UID");
    return forward(`${api}/api/v1/orders/${id.data}`, request, data => {
      const parsed = z.object({ uid }).passthrough().safeParse(data);
      return parsed.success && parsed.data.uid.toLowerCase() === id.data.toLowerCase() ? parsed.data : undefined;
    });
  }
  const owner = address.safeParse(query.get("owner"));
  if (!owner.success) return failure("A valid uid or owner is required");
  return forward(`${api}/api/v1/account/${owner.data}/orders`, request, data =>
    Array.isArray(data) ? data : undefined,
  );
}
