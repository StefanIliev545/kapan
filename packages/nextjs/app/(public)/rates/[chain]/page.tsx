import Link from "next/link";
import { notFound } from "next/navigation";
import { CHAIN_LABELS, RATES_TOKENS, SLUG_TO_CHAIN_ID, fmtPct, isValidChainSlug, tokenSlug } from "~~/utils/rates";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

export const revalidate = 300;

// Build without live RPC dependencies. Next caches each valid chain on its first visit.
export function generateStaticParams(): { chain: string }[] {
  return [];
}

type ChainParams = { params: Promise<{ chain: string }> };

export async function generateMetadata({ params }: ChainParams) {
  const { chain } = await params;
  if (!isValidChainSlug(chain)) notFound();
  const label = CHAIN_LABELS[chain];
  return getMetadata({
    title: `${label} Lending and Borrowing Rates | Kapan Finance`,
    description: `Compare supply and borrow rates reported by supported lending protocols on ${label}. Choose a token to inspect individual markets.`,
    canonicalPath: `/rates/${chain}`,
  });
}

export default async function ChainRatesPage({ params }: ChainParams) {
  const { chain } = await params;
  if (!isValidChainSlug(chain)) notFound();
  const label = CHAIN_LABELS[chain];
  const snapshot = await getChainRateSnapshot(SLUG_TO_CHAIN_ID[chain]);
  const present = new Set(snapshot.rows.map(row => tokenSlug(row.symbol)));
  const tokens = RATES_TOKENS.filter(token => present.has(token.slug));
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12">
      <nav aria-label="Breadcrumb" className="text-base-content/75 mb-5 text-sm">
        <Link className="underline underline-offset-4" href="/rates">
          Rates
        </Link>{" "}
        / {label}
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{label} lending and borrowing rates</h1>
      <p className="text-base-content/80 mt-4 leading-relaxed">
        Choose a token to compare the annual rates reported by individual lending protocols.
      </p>
      {!snapshot.complete && (
        <p className="my-4" role="status">
          Some market data is temporarily unavailable.
        </p>
      )}
      {snapshot.complete && !tokens.length && (
        <p className="my-4">No tracked tokens have reported rates on this network.</p>
      )}
      <ul className="mt-6 grid gap-2 sm:grid-cols-2">
        {tokens.map(token => {
          const borrowRates = snapshot.rows.filter(row => tokenSlug(row.symbol) === token.slug && row.borrowApr > 0);
          return (
            <li key={token.slug}>
              <Link
                prefetch={false}
                className="card-surface hover:bg-base-200 flex items-center justify-between gap-2 p-4"
                href={`/rates/${chain}/${token.slug}`}
              >
                <strong>{token.label}</strong>
                {borrowRates.length > 0 && (
                  <span className="text-base-content/75 text-sm">
                    Borrow from {fmtPct(Math.min(...borrowRates.map(row => row.borrowApr)))} APR
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-8">
        <Link className="text-primary underline underline-offset-4" href={`/markets?network=${chain}`} prefetch={false}>
          Explore {label} markets
        </Link>
      </p>
    </div>
  );
}
