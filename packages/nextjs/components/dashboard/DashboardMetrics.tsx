import { formatCurrency, formatCurrencyCompact } from "~~/utils/formatNumber";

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
        {metrics.map(({ label, value }) => (
          <div key={label} className="min-w-0 px-3 sm:px-5">
            <dt className="text-base-content/75 text-xs">{label}</dt>
            <dd className="mt-1 break-words font-mono text-lg font-semibold leading-tight tabular-nums sm:text-2xl">
              {unavailable ? "—" : Math.abs(value) < 10_000 ? formatCurrency(value) : (
                <>
                  <span className="sm:hidden" aria-hidden="true">{formatCurrencyCompact(value)}</span>
                  <span className="sr-only sm:not-sr-only">{formatCurrency(value)}</span>
                </>
              )}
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
