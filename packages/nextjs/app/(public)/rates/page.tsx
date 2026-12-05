import Link from "next/link";
import { RATES_CHAINS } from "~~/utils/rates";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata = getMetadata({
  title: "Lending and Borrowing Rates by Network | Kapan Finance",
  description:
    "Compare annual supply and borrow rates by network, token and protocol. Explore supported markets on Ethereum, Arbitrum, Base, Optimism and Linea.",
  canonicalPath: "/rates",
});

export default function RatesIndexPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Lending and borrowing rates</h1>
      <p className="text-base-content/80 mt-5 max-w-xl leading-relaxed">
        Choose a network to see which tokens have reported rates. Each comparison uses annualized on-chain interest
        rates and excludes token incentives and external staking yields.
      </p>
      <ul className="border-base-content/15 mt-8 divide-y divide-base-content/15 border-y">
        {RATES_CHAINS.map(chain => (
          <li key={chain.slug}>
            <Link
              prefetch={false}
              href={`/rates/${chain.slug}`}
              className="hover:text-primary flex items-center justify-between py-4 font-medium"
            >
              {chain.label} <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8">
        <Link href="/markets" prefetch={false} className="text-primary underline underline-offset-4">
          Explore the full markets dashboard
        </Link>
      </p>
    </div>
  );
}
