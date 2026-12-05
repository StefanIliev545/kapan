import { JsonLd } from "~~/components/common/JsonLd";
import Link from "next/link";
import { PortfolioLink } from "~~/components/home/PortfolioLink";

const faq = [
  {
    question: "Can I compare rates before connecting a wallet?",
    answer:
      "Yes. Explore Markets by network and token, or use the rates directory for a snapshot of supply and borrow rates on supported EVM networks. Rates change with market conditions.",
  },
  {
    question: "Which positions and actions appear in my portfolio?",
    answer:
      "Select a network to see the wallet assets and protocol positions Kapan can read there. Depending on the market, you can supply, withdraw, borrow, repay, change collateral or debt, or move a position to another supported market on the same chain. Available actions depend on the protocol, assets, permissions and liquidity.",
  },
  {
    question: "How do approvals and execution work?",
    answer:
      "Your position stays in its underlying protocol. Review the route and permissions in your wallet. Some actions bundle multiple steps in an atomic transaction and use a flash loan for temporary liquidity. Token approvals or protocol permissions can require separate confirmations.",
  },
  {
    question: "What can I automate?",
    answer:
      "On supported markets, you can set loan-to-value triggers and targets for recurring leverage or deleverage. Conditional orders can also use price triggers for actions such as swapping collateral or debt. A trigger alone does not guarantee execution. Check order status in the app.",
  },
  {
    question: "What should I review before signing?",
    answer:
      "Check the network, assets, amounts, rate, permissions and expected position after the action. Network gas, swap costs and flash-loan fees can apply. Borrowing and leverage expose a position to liquidation if its collateral no longer meets the underlying protocol’s requirements.",
  },
];

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

export default function InfoPageContent() {
  return (
    <article className="mx-auto w-full max-w-3xl px-6 pb-20 pt-12 sm:pt-20">
      <JsonLd value={faqSchema} />
      <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Using Kapan Finance</h1>
      <p className="text-base-content/80 mt-6 max-w-2xl text-lg leading-relaxed">
        Start with an asset or a position. Markets lets you compare lending options. Your portfolio shows what you hold
        and which actions your wallet can take.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-5">
        <Link className="btn btn-primary" href="/markets">
          Explore markets
        </Link>
        <PortfolioLink location="Info Page CTA" className="text-primary underline underline-offset-4">
          Open portfolio
        </PortfolioLink>
      </div>
      <section className="mt-14">
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Markets, positions and orders</h2>
        {faq.map(({ question, answer }) => (
          <details key={question} className="border-base-content/15 border-t py-4">
            <summary className="cursor-pointer rounded-sm text-base font-semibold leading-relaxed">{question}</summary>
            <p className="text-base-content/80 mt-3 max-w-2xl leading-relaxed">{answer}</p>
          </details>
        ))}
      </section>
      <section className="border-base-content/15 mt-10 border-t pt-8">
        <h2 className="text-2xl font-semibold tracking-tight">Contracts and audit coverage</h2>
        <p className="text-base-content/80 mt-4 leading-relaxed">
          The CODESPECT report covers the Starknet contracts and code revision named in the report. Check which
          contracts and network a route uses when reviewing a transaction.
        </p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
          <a className="text-primary underline underline-offset-4" href="/audits/022_CODESPECT_KAPAN_FINANCE.pdf">
            Read the Starknet audit (PDF)
          </a>
          <Link className="text-primary underline underline-offset-4" href="/contracts">
            View deployed contracts
          </Link>
        </div>
      </section>
    </article>
  );
}
