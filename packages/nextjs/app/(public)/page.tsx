import Image from "next/image";
import Link from "next/link";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import styles from "~~/components/home/Landing.module.css";
import { CompareMarketsLink, PortfolioLink } from "~~/components/home/PortfolioLink";
import { getMetadata, SITE_URL } from "~~/utils/scaffold-eth/getMetadata";

const description =
  "Compare supply and borrow rates for the same asset across DeFi protocols. Track your collateral and debt, repay a loan or move a supported position from your wallet.";

export const metadata = getMetadata({
  title: "DeFi lending markets and positions | Kapan Finance",
  description,
  canonicalPath: "/",
});

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Kapan Finance",
      url: SITE_URL,
      logo: `${SITE_URL}/seal-logo.png`,
    },
    {
      "@type": "WebApplication",
      name: "Kapan Finance",
      url: SITE_URL,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      description,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};
const organizationSchemaHtml = { __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") };

const comparisons = [
  { label: "USDC on Base", icon: "usdc", href: "/markets?network=base&q=USDC" },
  { label: "WETH on Ethereum", icon: "weth", href: "/markets?network=ethereum&q=WETH" },
  { label: "STRK on Starknet", icon: "strk", href: "/markets?network=starknet&q=STRK" },
];

export default function Home() {
  return (
    <div className={styles.landing}>
      <script type="application/ld+json" dangerouslySetInnerHTML={organizationSchemaHtml} />
      <div className={styles.heroBackdrop}>
        <div className={styles.hero}>
          <div className={styles.intro}>
            <h1>Compare lending markets. Manage your positions.</h1>
            <p>
              See what the same asset earns or costs across protocols, before you connect a wallet. Already have a loan?
              Open your positions to review collateral, repay debt or move to another supported market.
            </p>
            <div className={styles.actions}>
              <CompareMarketsLink className={styles.primary} />
              <PortfolioLink location="Landing Hero" className={styles.secondary}>
                Open my positions
              </PortfolioLink>
            </div>
          </div>

          <nav aria-labelledby="rate-directory" className={styles.directory}>
            <div className={styles.directoryHeading}>
              <h2 id="rate-directory">Try a comparison</h2>
              <Link href="/rates" className={styles.textLink} prefetch={false}>
                All rates
              </Link>
            </div>
            <ul>
              {comparisons.map(({ href, label, icon }) => (
                <li key={href}>
                  <Link prefetch={false} href={href} className={styles.networkLink}>
                    <Image src={`/logos/${icon}.svg`} alt="" width={28} height={28} />
                    <span>{label}</span>
                    <ChevronRightIcon aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link className={styles.directoryGuide} href="/blog/how-to-compare-usdc-lending-markets" prefetch={false}>
              How to compare USDC lending rates
            </Link>
          </nav>
        </div>
      </div>

      <section aria-labelledby="positions" className={styles.workspace}>
        <div className={styles.sectionIntro}>
          <h2 id="positions">What do you hold, and what do you owe?</h2>
          <p>
            Choose a network to see the positions in your wallet and the actions available in each market.
          </p>
        </div>
        <dl className={styles.capabilities}>
          <div>
            <dt>Track your balances</dt>
            <dd>
              Choose a network to see your supplied assets, outstanding debt and net value. Supported liquidity pool
              positions appear alongside your lending positions.
            </dd>
          </div>
          <div>
            <dt>Adjust a loan</dt>
            <dd>
              Add collateral or repay debt. On eligible markets, you can also switch the collateral or debt asset, or
              move the loan to another protocol on the same network.
            </dd>
          </div>
          <div>
            <dt>Set a conditional order</dt>
            <dd>
              On supported EVM markets, set a limit price for a swap or a loan-to-value trigger for a leverage change.
              Track open orders and cancel them from the orders page.
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="wallet-approvals" className={styles.guide}>
        <h2 id="wallet-approvals">Before you sign</h2>
        <p>
          Check the assets, amounts and permissions in your wallet. Costs depend on the network and the route you
          choose.
        </p>
        <div className={styles.resources}>
          <Link className={styles.textLink} href="/info" prefetch={false}>
            Costs and permissions
          </Link>
          <Link className={styles.textLink} href="/contracts" prefetch={false}>
            Contract addresses
          </Link>
          <a className={styles.textLink} href="/audits/022_CODESPECT_KAPAN_FINANCE.pdf">
            Starknet audit (PDF)
          </a>
        </div>
      </section>
    </div>
  );
}
