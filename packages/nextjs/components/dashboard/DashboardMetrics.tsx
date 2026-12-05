import { formatCurrency } from "~~/utils/formatNumber";

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
});

function MetricAmount({ label, value, alignRight }: { label: string; value: number; alignRight: boolean }) {
  const exact = formatCurrency(value);
  if (Math.abs(value) < 1_000) return <>{exact}</>;

  return (
    <>
      <details className="relative sm:hidden">
        <summary
          aria-label={`Exact ${label.toLowerCase()}, ${exact}`}
          className="cursor-pointer list-none decoration-dotted underline underline-offset-4 focus-visible:outline [&::-webkit-details-marker]:hidden"
        >
          {compactUsd.format(value)}
        </summary>
        <span className={`bg-base-100 border-base-300 absolute top-full z-10 mt-1 rounded border px-2 py-1 text-sm shadow-lg ${alignRight ? "right-0" : "left-0"}`}>
          {exact}
        </span>
      </details>
      <span className="hidden sm:inline">{exact}</span>
    </>
  );
}

interface DashboardMetricsProps {
  netWorth: number;
  totalSupply: number;
  totalDebt: number;
  isLoading?: boolean;
  connected?: boolean;
  networkName?: string;
  loadedSources?: number;
  expectedSources?: number;
}

export function DashboardMetrics({
  netWorth,
  totalSupply,
  totalDebt,
  isLoading = false,
  connected = true,
  networkName,
  loadedSources = 0,
  expectedSources = 0,
}: DashboardMetricsProps) {
  const partial = loadedSources < expectedSources;
  const unavailable = !connected || isLoading || (partial && loadedSources === 0 && totalSupply === 0 && totalDebt === 0);
  const metrics = [
    { label: "Net value", value: netWorth },
    { label: "Assets", value: totalSupply },
    { label: "Debt", value: totalDebt },
  ];

  return (
    <section aria-label={networkName ? `${networkName} portfolio totals` : "Portfolio totals"}>
      <dl className="bg-base-200 border-base-300 grid grid-cols-3 divide-x divide-base-300 rounded-lg border py-3">
        {metrics.map(({ label, value }, index) => (
          <div key={label} className="min-w-0 px-3 sm:px-5">
            <dt className="text-base-content/75 text-xs">{label}</dt>
            <dd className="mt-1 whitespace-nowrap font-mono text-sm font-semibold leading-tight tabular-nums min-[390px]:text-lg sm:whitespace-normal sm:break-words sm:text-2xl">
              {unavailable ? "—" : <MetricAmount label={label} value={value} alignRight={index === metrics.length - 1} />}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-base-content/75 mt-2 text-xs">
        {networkName && <strong>{networkName}. </strong>}
        {connected
          ? networkName === "Starknet"
            ? "Assets include reported deposits and collateral. Net value deducts debt."
            : "Assets include shown wallet holdings, deposits, collateral and liquidity positions. Net value deducts debt."
          : "Connect a wallet to see your balances on this network."}
      </p>
      {connected && partial && (
        <p role="status" className="text-base-content/75 mt-1 text-xs">
          {isLoading ? "No confirmed balances" : unavailable ? "Balances unavailable" : "Partial totals"}
          {" · "}{loadedSources} of {expectedSources} sources complete
        </p>
      )}
    </section>
  );
}
