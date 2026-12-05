import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import styles from "./PositionShowcase.module.css";

type LogoName = "morpho" | "aave" | "wsteth" | "weth" | "usdc" | "ptusdai" | "pendle" | "compound";

function Logo({ name, size = 32 }: { name: LogoName; size?: number }) {
  return (
    <Image
      alt=""
      src={`/logos/${name}.${name === "pendle" ? "png" : "svg"}`}
      width={size}
      height={size}
      className={styles.logo}
      unoptimized
    />
  );
}

function SectionHeading({
  id,
  label,
  title,
  children,
}: {
  id: string;
  label: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <p className={styles.eyebrow}>
        <span>{label.slice(0, 2)}</span>
        {label.slice(2)}
      </p>
      <h2 id={id}>{title}</h2>
      <p className={styles.intro}>{children}</p>
    </header>
  );
}

const protocols = {
  morpho: { name: "Morpho Blue", balance: "$6.55K", yield: "$241.28", apy: "+44.79%", utilization: 90 },
  aave: { name: "Aave V3", balance: "$2,356.66", yield: "−$7.45", apy: "−3.85%", utilization: 81 },
} as const;

function ProtocolSummary({ protocol }: { protocol: keyof typeof protocols }) {
  const values = protocols[protocol];
  const yieldClass = protocol === "aave" ? styles.loss : styles.gain;
  return (
    <div className={styles.protocol}>
      <div className={styles.identity}>
        <span className={styles.protocolIcon}>
          <Logo name={protocol} size={24} />
        </span>
        <div>
          <small>Protocol</small>
          <strong>{values.name}</strong>
        </div>
      </div>
      <dl className={styles.metrics}>
        <div>
          <dt>Balance</dt>
          <dd className={styles.gain}>{values.balance}</dd>
        </div>
        <div>
          <dt>Est. net (30d)</dt>
          <dd className={yieldClass}>{values.yield}</dd>
        </div>
        <div>
          <dt>Net APY</dt>
          <dd className={yieldClass}>{values.apy}</dd>
        </div>
        <div>
          <dt>Utilization</dt>
          <dd className={protocol === "morpho" ? styles.loss : styles.warn}>
            <meter min="0" max="100" value={values.utilization} aria-label="Utilization" />
            {values.utilization}%
          </dd>
        </div>
      </dl>
      <a className={styles.marketLink} href={protocol === "morpho" ? "/markets?q=PT-USDai" : "/markets?q=USDC"}>
        Markets <span aria-hidden="true">⌄</span>
      </a>
    </div>
  );
}

const collateralActions = [
  ["+", "Deposit", "Add collateral to the position."],
  ["−", "Withdraw", "Remove collateral within the market’s borrowing limits."],
  ["→", "Move", "Transfer supported collateral to another market on the same network."],
] as const;
const debtActions = [
  ["−", "Repay", "Use USDC to pay down the loan."],
  ["+", "Borrow", "Borrow more USDC against the collateral."],
  ["→", "Move", "Refinance the debt on another supported market."],
  ["×", "Close", "Repay the debt and release the remaining collateral."],
] as const;

function PositionLeg({ debt = false }: { debt?: boolean }) {
  const type = debt ? "Debt" : "Collateral";
  return (
    <div className={styles.leg}>
      <table className={styles.positionTable}>
        <caption className="sr-only">Example {type.toLowerCase()} position</caption>
        <thead>
          <tr>
            <th scope="col">{type}</th>
            <th scope="col">Balance</th>
            <th scope="col">{debt ? "APR" : "APY"}</th>
            {!debt && <th scope="col">LTV</th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              <span className={styles.asset}>
                <span className={styles.assetIcon}>
                  <Logo name={debt ? "usdc" : "ptusdai"} size={32} />
                  {!debt && (
                    <span className={styles.insetLogo}>
                      <Logo name="pendle" size={11} />
                    </span>
                  )}
                </span>
                {debt ? "USDC" : "PT-USDai"}
              </span>
            </th>
            <td className={debt ? styles.loss : styles.gain}>{debt ? "−$57.28K" : "$63.83K"}</td>
            <td>{debt ? "3.19%" : "7.46%"}</td>
            {!debt && <td className={styles.warn}>89.7%</td>}
          </tr>
        </tbody>
      </table>
      <div className={styles.actionStrip} aria-label={`Example ${type.toLowerCase()} actions`}>
        {(debt ? debtActions : collateralActions).map(([icon, action, explanation]) => (
          <details key={action} name={`preview-${type}`}>
            <summary>
              <span aria-hidden="true">{icon}</span> {action}
            </summary>
            <p>{explanation}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

function DashboardPreview() {
  return (
    <figure className={styles.preview}>
      <div className={styles.frame}>
        <div aria-hidden="true" className={styles.chrome}>
          <div className={styles.lights}>
            <i />
            <i />
            <i />
          </div>
          <span className={styles.url}>app.kapan.finance</span>
        </div>
        <div className={styles.dashboard}>
          <ProtocolSummary protocol="morpho" />
          <div className={styles.positions}>
            <div className={styles.positionsTitle}>
              <span>Your positions</span>
              <span className={styles.count}>1 market</span>
            </div>
            <details open className={styles.pair}>
              <summary className={styles.pairHeading}>
                <span className={styles.pairName}>
                  <span className={styles.pairedLogos}>
                    <Logo name="ptusdai" size={22} />
                    <Logo name="usdc" size={22} />
                  </span>{" "}
                  PT-USDai/USDC
                </span>
                <span className={styles.pairMetrics}>
                  <span>
                    Net <b className={styles.gain}>$6.55K</b>
                  </span>
                  <span>
                    APY <b className={styles.gain}>+44.79%</b>
                  </span>
                  <span>
                    LTV <b className={styles.warn}>89.7%</b> / 92%
                  </span>
                  <span>
                    Est. net (30d) <b className={styles.gain}>$241.28</b>
                  </span>
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  ⌃
                </span>
              </summary>
              <div className={styles.legs}>
                <PositionLeg />
                <PositionLeg debt />
              </div>
            </details>
          </div>
          <div className={styles.secondaryProtocol}>
            <ProtocolSummary protocol="aave" />
          </div>
        </div>
      </div>
      <figcaption>Example portfolio · Illustrative balances and rates</figcaption>
    </figure>
  );
}

function Asset({
  logo,
  amount,
  label,
  suffix,
  gain = false,
}: {
  logo: LogoName;
  amount: string;
  label?: string;
  suffix?: string;
  gain?: boolean;
}) {
  return (
    <div className={styles.flowAsset}>
      <Logo name={logo} size={36} />
      <div>
        {label && <small>{label}</small>}
        <span className={gain ? styles.gain : undefined}>{amount}</span>
        {suffix && <em>{suffix}</em>}
      </div>
    </div>
  );
}

function Badge({ logo, name, note }: { logo: LogoName; name: string; note?: string }) {
  return (
    <div className={styles.badge}>
      <span>
        <Logo name={logo} size={32} />
        {name}
      </span>
      {note && <small>{note}</small>}
    </div>
  );
}

function Rate({ label, value, before }: { label: string; value: string; before?: string }) {
  return (
    <div className={styles.rate}>
      <small>{label}</small>
      <div>
        {before && <del>{before}</del>}
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function Arrow() {
  return (
    <span aria-hidden="true" className={styles.arrow}>
      →
    </span>
  );
}

function MiniAsset({ logo, children, debt = false }: { logo: LogoName; children: ReactNode; debt?: boolean }) {
  return (
    <span className={styles.miniAsset}>
      <Logo name={logo} size={18} />
      <span className={debt ? styles.loss : undefined}>{children}</span>
    </span>
  );
}

function Compare({ entries }: { entries: readonly (readonly [LogoName, string])[] }) {
  return (
    <div className={styles.comparison}>
      {entries.map(([logo, text]) => (
        <MiniAsset key={logo} logo={logo}>
          {text}
        </MiniAsset>
      ))}
    </div>
  );
}

function Automation() {
  const options = [
    { id: "reduce", label: "Reduce leverage", trigger: "Above 70% LTV", action: "Sell some collateral to repay debt." },
    { id: "increase", label: "Increase leverage", trigger: "Below 40% LTV", action: "Borrow to add more collateral." },
  ] as const;
  return (
    <fieldset className={styles.rules}>
      <legend className="sr-only">Example leverage rule</legend>
      {options.map(({ id, label }, index) => (
        <Fragment key={id}>
          <input
            className={styles.choice}
            type="radio"
            name="example-leverage"
            id={`rule-${id}`}
            defaultChecked={index === 0}
          />
          <label htmlFor={`rule-${id}`}>{label}</label>
        </Fragment>
      ))}
      <div className={styles.ruleExamples}>
        {options.map(option => (
          <div key={option.id} className={styles.rule}>
            <div className={styles.ruleNumbers}>
              <div>
                <small>Trigger</small>
                <b>{option.trigger}</b>
              </div>
              <Arrow />
              <div>
                <small>Target</small>
                <b>55% LTV</b>
              </div>
            </div>
            <div className={styles.range} aria-hidden="true">
              <i />
            </div>
            <p>{option.action}</p>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

const supplyComparisons = [
  ["morpho", "Morpho 3.21%"],
  ["compound", "Compound 2.89%"],
] as const;
const borrowComparisons = [
  ["aave", "Aave 4.80%"],
  ["compound", "Compound 5.12%"],
] as const;

const examples = [
  {
    key: "refinance",
    label: "Refinance",
    description: "Move collateral and debt together to another supported market on the same network.",
    content: (
      <>
        <Badge logo="aave" name="Aave V3" note="Current" />
        <div className={styles.position}>
          <small>Position</small>
          <div>
            <MiniAsset logo="wsteth">5.25 wstETH</MiniAsset>
            <MiniAsset logo="usdc" debt>
              −12,000 USDC
            </MiniAsset>
          </div>
        </div>
        <Arrow />
        <Badge logo="morpho" name="Morpho Blue" note="New market" />
        <Rate label="Borrow APR" before="4.80%" value="3.20%" />
      </>
    ),
  },
  {
    key: "swap",
    label: "Swap",
    description:
      "Change the collateral or debt asset in an existing position. Compare the quoted amount and yield before signing.",
    content: (
      <>
        <Asset logo="weth" amount="2.5" suffix="WETH" label="Current collateral" />
        <Arrow />
        <Asset logo="wsteth" amount="2.15" suffix="wstETH" label="New collateral" gain />
        <Rate label="APY difference" value="+0.8 pts" />
      </>
    ),
  },
  {
    key: "automate",
    label: "Automate",
    description:
      "On supported EVM markets, set a loan-to-value trigger and a target for reducing or increasing leverage.",
    content: <Automation />,
  },
  {
    key: "loop",
    label: "Loop",
    description:
      "Build a leveraged position from a supported token. Review borrowing costs alongside the collateral yield.",
    content: (
      <>
        <Asset logo="wsteth" amount="5.0" suffix="wstETH" label="You deposit" />
        <Arrow />
        <div className={styles.leverage}>
          <b>3× leverage</b>
          <small>wstETH / WETH</small>
        </div>
        <Arrow />
        <div className={styles.stacked}>
          <MiniAsset logo="wsteth">15.0 wstETH supplied</MiniAsset>
          <MiniAsset logo="weth" debt>
            ≈11.63 WETH debt
          </MiniAsset>
        </div>
        <Rate label="Example net APY" value="+4.2%" />
      </>
    ),
  },
  {
    key: "pendle",
    label: "Pendle",
    description:
      "Use a Pendle principal token as collateral in supported markets. Its yield to maturity and the variable cost of borrowing both affect the position.",
    content: (
      <>
        <Asset logo="ptusdai" amount="PT-USDai" label="Pendle principal token" />
        <Arrow />
        <Rate label="PT yield at entry" value="8.42%" />
        <div className={styles.comparison}>
          <span>Leverage</span>
          <span>Swap</span>
          <span>Refinance</span>
        </div>
      </>
    ),
  },
  {
    key: "lend",
    label: "Lend",
    description: "Compare what lenders earn on the same asset before choosing where to supply it.",
    content: (
      <>
        <Asset logo="usdc" amount="5,000" suffix="USDC" label="Deposit" />
        <Arrow />
        <Badge logo="aave" name="Aave V3" />
        <Rate label="Supply APY" value="3.40%" />
        <Compare entries={supplyComparisons} />
      </>
    ),
  },
  {
    key: "borrow",
    label: "Borrow",
    description: "Borrow against your collateral. Compare the cost of the same loan across supported markets.",
    content: (
      <>
        <Asset logo="wsteth" amount="5.25" suffix="wstETH" label="Collateral" />
        <Arrow />
        <Asset logo="usdc" amount="10,000" suffix="USDC" label="Borrow" />
        <Arrow />
        <Badge logo="morpho" name="Morpho" />
        <Rate label="Borrow APR" value="3.20%" />
        <Compare entries={borrowComparisons} />
      </>
    ),
  },
] as const;

function ActionExamples() {
  return (
    <fieldset className={styles.examples}>
      <legend className="sr-only">Explore position actions</legend>
      {examples.map(({ key, label }, index) => (
        <Fragment key={key}>
          <input
            className={styles.choice}
            id={`example-${key}`}
            name="position-example"
            type="radio"
            defaultChecked={index === 0}
            aria-controls={`flow-${key}`}
          />
          <label id={`label-${key}`} htmlFor={`example-${key}`}>
            {label}
          </label>
        </Fragment>
      ))}
      <div className={styles.panels}>
        {examples.map(({ key, description, content }) => (
          <section key={key} id={`flow-${key}`} aria-labelledby={`label-${key}`} className={styles.panel}>
            <p>{description}</p>
            <div className={styles.flow}>{content}</div>
          </section>
        ))}
      </div>
    </fieldset>
  );
}

export function PositionShowcase() {
  return (
    <div className={styles.showcase}>
      <section id="portfolio-preview" aria-labelledby="portfolio-preview-heading" className={styles.section}>
        <SectionHeading id="portfolio-preview-heading" label="01 / PORTFOLIO" title="STOP COUNTING TABS.">
          Choose a network. See your collateral, debt, rates and liquidation exposure across supported protocols, with
          the actions beside each position.
        </SectionHeading>
        <DashboardPreview />
      </section>
      <section id="position-actions" aria-labelledby="position-actions-heading" className={styles.section}>
        <SectionHeading id="position-actions-heading" label="02 / ACTIONS" title="WHAT’S YOUR NEXT MOVE?">
          A different rate. A different asset. A rule for your leverage. Explore what you can change.
        </SectionHeading>
        <ActionExamples />
        <p className={styles.note}>
          Illustrative examples. Rates, available actions and execution costs depend on the market.
        </p>
      </section>
    </div>
  );
}
