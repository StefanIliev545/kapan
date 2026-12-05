import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { HeroBackdrop } from "~~/components/home/HeroBackdrop";
import { HeroTitle } from "~~/components/home/HeroTitle";
import { LandingClose } from "~~/components/home/LandingClose";
import { PositionShowcase } from "~~/components/home/PositionShowcase";
import styles from "~~/components/home/Landing.module.css";
import { CompareMarketsLink, PortfolioLink } from "~~/components/home/PortfolioLink";
import { getMetadata, SITE_URL } from "~~/utils/scaffold-eth/getMetadata";

const description =
  "Compare DeFi lending markets, supply assets to earn interest or borrow against collateral. Move eligible loans between protocols and set rules for leverage.";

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
      <section className={styles.hero} aria-labelledby="landing-title">
        <HeroBackdrop />
        <div className={styles.intro}>
          <span className={styles.chapter} aria-hidden="true"><b>00</b> / Kapan</span>
          <h1 id="landing-title"><HeroTitle /></h1>
          <p>Choose a market to lend your assets or borrow against them. Already have a loan? Move it with its collateral to another supported market on the same network, without first paying it off from your wallet.</p>
          <div className={styles.actions}>
            <PortfolioLink location="Landing Hero" className={styles.primary}>
              See my positions <ArrowRightIcon aria-hidden="true" />
            </PortfolioLink>
            <CompareMarketsLink className={styles.secondary} />
          </div>
        </div>
      </section>

      <nav className={styles.comparisons} aria-label="Market comparisons">
        <h2>Explore by asset</h2>
        <ul>
          {comparisons.map(({ href, label, icon }) => (
            <li key={href}>
              <Link prefetch={false} href={href}>
                <Image src={`/logos/${icon}.svg`} alt="" width={22} height={22} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <Link className={styles.guide} href="/blog/how-to-compare-usdc-lending-markets" prefetch={false}>
          How to compare USDC lending rates
        </Link>
      </nav>
      <PositionShowcase />
      <LandingClose />
    </div>
  );
}
