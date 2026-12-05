import { JsonLd } from "~~/components/common/JsonLd";
import Link from "next/link";
import { PortfolioLink } from "~~/components/home/PortfolioLink";

const faq = [
  {
    question: "Where can I compare lending markets?",
    answer:
      "Open Markets, choose a network and search for an asset. Expand it to compare the supply yield, borrowing cost and utilization reported by individual markets. The public Rates directory gives a separate APR snapshot for selected EVM networks. For a Pendle principal token, check its maturity and quoted implied yield alongside the cost of borrowing.",
  },
  {
    question: "Can I start a loan or add to an existing one?",
    answer:
      "From an eligible market or position, you can supply an asset, withdraw it, borrow against collateral or repay debt. Some markets let you deposit collateral and borrow together. Multiply uses borrowed funds to add collateral to a supported pair, increasing both your exposure and your debt.",
  },
  {
    question: "Can I move a loan without buying the debt token first?",
    answer:
      "On a supported refinance route, Kapan uses temporary liquidity to repay the source loan, moves your selected collateral and borrows the same debt asset in a compatible market on the same chain. The destination has to accept the assets and the resulting loan. You can also move an eligible supply balance on its own.",
  },
  {
    question: "What if I want to change just one side of a loan?",
    answer:
      "A collateral swap replaces the asset backing the loan. A debt swap changes what you owe. Repayment from collateral sells part of what you supplied to pay down the debt. Open the position to see which choices its protocol and asset pair support.",
  },
  {
    question: "How do limit orders and leverage rules differ?",
    answer:
      "On eligible EVM positions, a price-limited order specifies acceptable exchange terms. A loan-to-value order monitors the position. An upper trigger can sell collateral to reduce debt, and a lower trigger can borrow to add collateral. You choose the target ratio. An order still needs a fill. Orders shows its status and recorded fills and lets you cancel an active conditional order.",
  },
  {
    question: "Can I see liquidity positions or move assets between networks?",
    answer:
      "On supported networks, Positions also shows Uniswap and Aerodrome liquidity positions, including uncollected fees. Their Manage links open the underlying protocol. The EVM wallet section offers swaps and a separate bridge powered by LI.FI. The bridge transfers tokens held in your wallet between networks.",
  },
  {
    question: "Which Starknet actions can I use?",
    answer:
      "The Starknet portfolio reads Vesu and Nostra positions. Eligible loans can move between supported pools or protocols. Vesu also offers collateral swaps, debt swaps and closing with collateral for compatible pairs. If a paymaster quote is available, the wallet can use a supported token for gas.",
  },
  {
    question: "What should I review before signing?",
    answer:
      "Check the network, destination, assets, amounts, permissions and resulting debt. Some routes bundle operations into one transaction. A first-use token approval or a protocol permission can take a separate confirmation. Gas, swaps and flash liquidity can carry costs. Your collateral and debt still follow the underlying market’s liquidation rules.",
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
        Compare where to supply or borrow. If you already have a loan, open it to see whether you can change the asset,
        move the position, repay from collateral or set a leverage rule.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-5">
        <Link className="btn btn-primary" href="/markets" prefetch={false}>
          Explore markets
        </Link>
        <PortfolioLink location="Info Page CTA" className="text-primary underline underline-offset-4">
          Open portfolio
        </PortfolioLink>
      </div>
      <section className="mt-14">
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">What can I do with Kapan?</h2>
        {faq.map(({ question, answer }) => (
          <details key={question} className="border-base-content/15 border-t py-4">
            <summary className="cursor-pointer rounded-sm text-base font-semibold leading-relaxed">{question}</summary>
            <p className="text-base-content/80 mt-3 max-w-2xl leading-relaxed">{answer}</p>
          </details>
        ))}
      </section>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
        <Link className="text-primary underline underline-offset-4" href="/#position-actions">Walk through a position change</Link>
        <Link className="text-primary underline underline-offset-4" href="/blog/optimizing-defi-borrowing-costs">Follow a refinance from start to finish</Link>
        <Link className="text-primary underline underline-offset-4" href="/orders" prefetch={false}>Open orders and history</Link>
      </div>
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
