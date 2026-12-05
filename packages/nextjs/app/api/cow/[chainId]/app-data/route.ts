import type { NextRequest } from "next/server";
import { type Params, failure, forward, hash, orderbook } from "../../orderbook.server";
import { keccak256, stringToHex } from "viem";
import { z } from "zod";

const document = z.record(z.unknown());
const envelope = z.object({ fullAppData: z.string() });
const contentHash = (text: string) => keccak256(stringToHex(text));

function readDocument(data: unknown, expected: string) {
  const result = envelope.safeParse(data);
  if (!result.success || contentHash(result.data.fullAppData) !== expected.toLowerCase()) return undefined;
  const parsed = document.safeParse(JSON.parse(result.data.fullAppData));
  return parsed.success ? { fullAppData: parsed.data } : undefined;
}

export async function GET(request: NextRequest, { params }: Params) {
  const api = orderbook((await params).chainId);
  const id = hash.safeParse(request.nextUrl.searchParams.get("hash"));
  if (!api || !id.success) return failure("A supported chain and app-data hash are required");
  return forward(`${api}/api/v1/app_data/${id.data}`, request, data => readDocument(data, id.data));
}

export async function PUT(request: NextRequest, { params }: Params) {
  const api = orderbook((await params).chainId);
  if (!api) return failure("Unsupported chain");
  const parsed = envelope.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure("A fullAppData JSON string is required");
  try {
    if (!document.safeParse(JSON.parse(parsed.data.fullAppData)).success) return failure("Invalid app-data document");
  } catch {
    return failure("Invalid app-data document");
  }
  const expected = contentHash(parsed.data.fullAppData);
  const response = await forward(
    `${api}/api/v1/app_data`,
    request,
    data => {
      const provided = hash.safeParse(
        typeof data === "string" ? data : z.object({ appDataHash: hash }).safeParse(data).data?.appDataHash,
      );
      return provided.success && provided.data.toLowerCase() === expected ? expected : undefined;
    },
    parsed.data,
  );
  if (response.status !== 409) return response;
  // A conflict alone does not establish that the exact document is available for settlement.
  const check = await forward(
    `${api}/api/v1/app_data/${expected}`,
    request,
    data => readDocument(data, expected),
    undefined,
    "GET",
  );
  return check.ok ? Response.json(expected) : failure("Could not verify the conflicting app-data registration", 502);
}
