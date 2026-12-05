import type { NextRequest } from "next/server";
import { type Params, address, amount, failure, forward, orderbook } from "../../orderbook.server";
import { z } from "zod";

const requestSchema = z
  .object({
    sellToken: address,
    buyToken: address,
    from: address,
    kind: z.enum(["buy", "sell"]),
    sellAmountBeforeFee: amount.optional(),
    sellAmountAfterFee: amount.optional(),
    buyAmountAfterFee: amount.optional(),
  })
  .passthrough();
const quoteSchema = z
  .object({
    quote: z
      .object({
        sellToken: address,
        buyToken: address,
        sellAmount: amount,
        buyAmount: amount,
        feeAmount: amount,
        kind: z.enum(["buy", "sell"]),
      })
      .passthrough(),
  })
  .passthrough();

export async function POST(request: NextRequest, { params }: Params) {
  const api = orderbook((await params).chainId);
  if (!api) return failure("Unsupported chain");
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return failure("Invalid quote request");
  const details = input.data;
  const size =
    details.kind === "buy" ? details.buyAmountAfterFee : (details.sellAmountBeforeFee ?? details.sellAmountAfterFee);
  if (!size || BigInt(size) === 0n) return failure("A positive order amount is required");
  return forward(
    `${api}/api/v1/quote`,
    request,
    data => {
      const parsed = quoteSchema.safeParse(data);
      if (!parsed.success) return undefined;
      const { quote } = parsed.data;
      return quote.kind === details.kind &&
        quote.sellToken.toLowerCase() === details.sellToken.toLowerCase() &&
        quote.buyToken.toLowerCase() === details.buyToken.toLowerCase() &&
        BigInt(quote.sellAmount) > 0n &&
        BigInt(quote.buyAmount) > 0n
        ? parsed.data
        : undefined;
    },
    input.data,
  );
}
