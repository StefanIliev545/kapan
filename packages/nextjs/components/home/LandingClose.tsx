import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  ArrowsRightLeftIcon,
  DocumentMagnifyingGlassIcon,
  FingerPrintIcon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import { PortfolioLink } from "./PortfolioLink";
import styles from "./LandingClose.module.css";

const reviewItems = [
  {
    icon: WalletIcon,
    title: "Change what backs your loan",
    text: "Keep an eligible loan open while swapping its collateral, or sell part of the collateral to pay down what you owe.",
  },
  {
    icon: FingerPrintIcon,
    title: "Set your conditions",
    text: "On eligible EVM positions, set a price limit for a swap or a loan-to-value trigger and target for leverage. Check Orders to see whether it fills.",
  },
  {
    icon: ArrowsRightLeftIcon,
    title: "Review costs and permissions",
    text: "Check swap costs, flash-loan fees and any separate token approvals. On Starknet, eligible transactions can pay gas in a token listed by the paymaster.",
  },
  {
    icon: DocumentMagnifyingGlassIcon,
    title: "Check the contracts",
    text: "Look up the routers and gateways for your network. The CODESPECT audit names the Starknet contracts and code revision it reviewed.",
  },
];

type Logo = readonly [name: string, asset: string];

const protocols: readonly Logo[] = [
  ["Aave", "aave"], ["Compound", "compound"], ["Morpho", "morpho"],
  ["Euler", "euler"], ["Spark", "spark"], ["Alchemix", "alchemix"],
  ["Venus", "venus"], ["Vesu", "vesu"], ["Nostra", "nostra"],
];
const networks: readonly Logo[] = [
  ["Ethereum", "eth"], ["Base", "base"], ["Arbitrum", "arb"],
  ["Optimism", "op"], ["Linea", "linea"], ["Starknet", "starknet"],
];

function LogoRow({ label, items }: { label: string; items: readonly Logo[] }) {
  return (
    <div className={styles.logoRow}>
      <h3>{label}</h3>
      <ul>
        {items.map(([name, logo]) => (
          <li key={name}>
            <Image src={`/logos/${logo}.svg`} alt="" width={18} height={18} />
            <span>{name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LandingClose() {
  return (
    <>
      <section id="landing-section-3" className={styles.chapter} aria-labelledby="landing-heading-3">
        <p className={styles.tag}><span>03</span> / Why</p>
        <h2 id="landing-heading-3" className={styles.title}>Your wallet. Your call.</h2>
        <p className={styles.intro}>Before you sign, see which assets will move, which market will hold them and what your wallet needs to approve.</p>
        <div className={styles.cards}>
          {reviewItems.map(({ icon: Icon, title, text }) => (
            <article key={title} className={styles.card}>
              <Icon aria-hidden="true" className={styles.icon} />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <nav className={styles.resources} aria-label="Review costs and contracts">
          <Link href="/info" prefetch={false}>Costs and permissions</Link>
          <Link href="/contracts" prefetch={false}>Contract addresses</Link>
          <a href="/audits/022_CODESPECT_KAPAN_FINANCE.pdf">Starknet audit (PDF)</a>
        </nav>
        <div className={styles.support}>
          <LogoRow label="Lending protocols" items={protocols} />
          <LogoRow label="Market networks" items={networks} />
        </div>
      </section>
      <section id="landing-section-4" className={`${styles.chapter} ${styles.start}`} aria-labelledby="landing-heading-4">
        <p className={styles.tag}><span>04</span> / Start</p>
        <h2 id="landing-heading-4" className={styles.title}>Get started.</h2>
        <p className={styles.intro}>Choose a network to see your balances, deposits and loans. Open a supported protocol to supply an asset or select a position to see what you can change.</p>
        <div className={styles.lockup}>
          <Image src="/seal-logo.png" alt="" width={80} height={80} sizes="80px" />
          <span>Kapan</span>
        </div>
        <PortfolioLink location="Landing Start" className={styles.cta}>
          See my positions <ArrowRightIcon aria-hidden="true" />
        </PortfolioLink>
        <nav className={styles.community} aria-label="Kapan community">
          <a href="https://discord.gg/Vjk6NhkxGv">Discord</a>
          <a href="https://t.me/+vYCKr2TrOXRiODg0">Telegram</a>
          <a href="https://x.com/KapanFinance">X</a>
          <a href="https://github.com/StefanIliev545/kapan">GitHub</a>
        </nav>
      </section>
    </>
  );
}
