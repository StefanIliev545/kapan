import { NextResponse } from "next/server";
import { type ProtocolRateRow, getChainRates } from "~~/utils/server/protocolRates.server";

export interface ChainRatesResponse {
  rows: ProtocolRateRow[];
}

/**
 * Current supply and borrow rates of the pooled protocols (Aave, Spark, Compound, Venus) on a chain,
 * read on the server so they are available before a wallet connects. Used by the Positions hero
 * (components/dashboard/NoWalletHero.tsx).
 *
 * TODO: Morpho and Euler are missing, as they are in getChainRates; the design shows them on the
 * line too. Add them here once protocolRates.server.ts can read them.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ chainId: string }> }) {
  const { chainId: raw } = await params;
  const chainId = Number(raw);
  if (!Number.isInteger(chainId) || chainId <= 0) {
    return NextResponse.json({ error: "Invalid chain id" }, { status: 400 });
  }

  try {
    const rows = await getChainRates(chainId);
    return NextResponse.json({ rows } satisfies ChainRatesResponse, {
      // Rates move slowly; let the CDN answer for five minutes and refresh in the background
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    console.error("[rates] failed to read chain rates", chainId, error);
    return NextResponse.json({ error: "Could not load rates" }, { status: 502 });
  }
}
