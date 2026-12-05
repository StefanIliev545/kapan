import { JsonLd } from "~~/components/common/JsonLd";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  CHAIN_LABELS,
  PROTOCOL_LABELS,
  SLUG_TO_CHAIN_ID,
  fmtPct,
  isValidChainSlug,
  isValidTokenSlug,
  tokenLabel,
  tokenSlug,
} from "~~/utils/rates";
import { SITE_URL, getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

export const revalidate = 300;

export function generateStaticParams(): { chain: string; token: string }[] {
  return [];
}

type RateParams = { params: Promise<{ chain: string; token: string }> };

async function getRatePage(chain: string, token: string) {
  if (!isValidChainSlug(chain) || !isValidTokenSlug(token)) notFound();
  const snapshot = await getChainRateSnapshot(SLUG_TO_CHAIN_ID[chain]);
  const rows = snapshot.rows.filter(row => tokenSlug(row.symbol) === token);
  // A partial response cannot establish that the market is absent.
  if (!rows.length && snapshot.complete) notFound();
  return { rows, snapshot, network: CHAIN_LABELS[chain], symbol: tokenLabel(token) };
}

export async function generateMetadata({ params }: RateParams): Promise<Metadata> {
  const { chain, token } = await params;
  const { rows, network, symbol } = await getRatePage(chain, token);
  const metadata = getMetadata({
    title: `${symbol} Lending and Borrowing Rates on ${network} | Kapan Finance`,
    description: `Compare the annual supply and borrow rates reported for ${symbol} on ${network} by lending protocol. Open Markets to explore available options.`,
    canonicalPath: `/rates/${chain}/${token}`,
  });
  return rows.length ? metadata : { ...metadata, robots: { index: false, follow: true } };
}

export default async function RatesPage({ params }: RateParams) {
  const { chain, token } = await params;
  const { rows, snapshot, network, symbol } = await getRatePage(chain, token);
  const sorted = rows.sort((a, b) => b.supplyApr - a.supplyApr);
  const breadcrumbs = [
    { name: "Rates", path: "/rates" },
    { name: network, path: `/rates/${chain}` },
    { name: symbol, path: `/rates/${chain}/${token}` },
  ];
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: SITE_URL + path,
    })),
  };

  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-12">
      <JsonLd value={schema} />
      <nav className="text-base-content/75 mb-5 text-sm" aria-label="Breadcrumb">
        <Link href="/rates" className="underline underline-offset-4">
          Rates
        </Link>{" "}
        /{" "}
        <Link href={`/rates/${chain}`} className="underline underline-offset-4">
          {network}
        </Link>{" "}
        / {symbol}
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        {symbol} lending and borrowing rates on {network}
      </h1>
      <p className="text-base-content/80 mt-4 leading-relaxed">
        Compare annual interest rates for the markets listed below. Rates vary with utilization. Figures exclude
        compounding, token incentives, fees and external staking yields.
      </p>
      {!snapshot.complete && (
        <p className="mt-4" role="status">
          Some market data is temporarily unavailable.
        </p>
      )}
      {rows.length > 0 && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="text-base-content/75 pb-3 text-left">
              Snapshot at{" "}
              <time dateTime={snapshot.fetchedAt}>{snapshot.fetchedAt.replace("T", " ").slice(0, 16)} UTC</time>
            </caption>
            <thead className="border-base-content/20 border-y">
              <tr>
                <th scope="col" className="py-3">
                  Market
                </th>
                <th scope="col" className="px-2 text-right">
                  Supply APR
                </th>
                <th scope="col" className="text-right">
                  Borrow APR
                </th>
              </tr>
            </thead>
            <tbody className="divide-base-content/10 divide-y">
              {sorted.map(row => (
                <tr key={`${row.protocol}-${row.tokenAddress}`}>
                  <th scope="row" className="py-3 font-medium">
                    {PROTOCOL_LABELS[row.protocol]} · {row.symbol}
                  </th>
                  <td className="px-2 text-right font-mono tabular-nums">{fmtPct(row.supplyApr)}</td>
                  <td className="text-right font-mono tabular-nums">
                    {row.borrowApr > 0 ? fmtPct(row.borrowApr) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-base-content/70 mt-3 text-sm">
            A dash means the gateway reported no positive borrow rate. Check market availability before borrowing.
          </p>
        </div>
      )}
      <Link href={`/markets?network=${chain}&q=${encodeURIComponent(symbol)}`} prefetch={false} className="btn btn-primary mt-8">
        Explore {symbol} markets
      </Link>
    </article>
  );
}
