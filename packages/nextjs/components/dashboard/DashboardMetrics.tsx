"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { NETWORKS } from "~~/components/markets/marketDirectory";
import { formatCurrency } from "~~/utils/formatNumber";

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
});

function MetricAmount({ label, value, primary = false }: { label: string; value: number; primary?: boolean }) {
  const exact = formatCurrency(value);
  if (exact.length <= (primary ? 10 : 11)) return <>{exact}</>;
  // At wider phone sizes the net value has room for a few more digits beside the disclosure.
  const fitsWidePhone = primary && exact.length <= 13;

  return (
    <>
      <details className={fitsWidePhone ? "w-fit min-[380px]:hidden" : "w-fit sm:hidden"}>
        <summary
          aria-label={`Exact ${label.toLowerCase()}, ${exact}`}
          className="cursor-pointer list-none underline decoration-dotted underline-offset-4 focus-visible:outline [&::-webkit-details-marker]:hidden"
        >
          {compactUsd.format(value)}
        </summary>
        <span className="bg-base-100 border-base-content/20 absolute left-0 top-full z-10 mt-1 rounded border px-2 py-1 text-sm font-medium shadow-lg">
          {exact}
        </span>
      </details>
      <span className={fitsWidePhone ? "hidden min-[380px]:inline" : "hidden sm:inline"}>{exact}</span>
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
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const region = networkName ? `${networkName} portfolio totals` : "Portfolio totals";
  if (!connected) {
    const network = Object.entries(NETWORKS).find(([, name]) => name === networkName)?.[0];
    return (
      <section aria-label={region} className="border-base-content/15 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y py-4">
        <p className="text-base-content/80 m-0 text-sm">
          Connect a wallet to see your balances and positions{networkName ? ` on ${networkName}` : ""}.
        </p>
        <Link href={network ? `/markets?network=${network}` : "/markets"} prefetch={false}
          className="text-base-content inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline focus-visible:outline">
          Browse markets <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </section>
    );
  }

  const partial = loadedSources < expectedSources;
  const knownCoverage = expectedSources > 0 && loadedSources <= expectedSources;
  const noAmountsReported = loadedSources === 0 && totalSupply === 0 && totalDebt === 0;
  const unavailable = isLoading || (noAmountsReported && (partial || !knownCoverage));
  let coverage = "";
  if (isLoading) coverage = "No confirmed balances";
  else if (unavailable) coverage = "Balances unavailable";
  else if (partial) coverage = "Partial totals";
  return (
    <section aria-label={region} className="border-base-content/15 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 border-y py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-8 sm:py-3">
      <dl className="relative col-start-1 row-start-1 m-0 min-w-0">
        <dt className="text-base-content/75 text-xs font-medium sm:text-sm">Net value</dt>
        <dd className="text-base-content m-0 mt-0.5 whitespace-nowrap font-mono text-2xl font-semibold leading-none tracking-tight tabular-nums sm:whitespace-normal sm:break-words sm:text-[1.875rem]">
          {unavailable ? "—" : <MetricAmount label="Net value" value={netWorth} primary />}
        </dd>
      </dl>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(open => !open)}
        className="text-base-content/80 hover:text-base-content col-start-2 row-start-1 inline-flex min-h-9 items-center gap-1 self-center justify-self-end rounded px-1 text-xs font-medium focus-visible:outline sm:col-start-3 sm:text-sm"
      >
        Balance breakdown
        <ChevronDownIcon aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
      </button>
      <p role="status" className="text-base-content/75 col-span-full row-start-2 m-0 mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 text-xs">
        <span aria-hidden="true" className={`size-1.5 rounded-full ${knownCoverage && !partial && !unavailable ? "bg-success" : "bg-warning"}`} />
        {knownCoverage ? (
          <>
            {coverage && <span className="font-medium">{coverage} ·</span>}
            <span>{loadedSources} of {expectedSources} sources complete</span>
          </>
        ) : "Source coverage unavailable"}
      </p>
      <div id={panelId} className={`${expanded ? "col-span-full row-start-3 mt-3" : "hidden"} sm:contents`}>
        <dl aria-label="Assets and debt" className="relative m-0 flex flex-wrap items-end gap-x-6 gap-y-2 sm:col-start-2 sm:row-start-1">
          {[{ label: "Assets", value: totalSupply }, { label: "Debt", value: totalDebt }].map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-base-content/65 text-xs">{label}</dt>
              <dd className="text-base-content/90 m-0 mt-1 whitespace-nowrap font-mono text-base font-medium leading-none tabular-nums sm:whitespace-normal sm:break-words sm:text-lg">
                {unavailable ? "—" : <MetricAmount label={label} value={value} />}
              </dd>
            </div>
          ))}
        </dl>
        {expanded && (
          <p className="text-base-content/75 col-span-full row-start-3 mb-0 mt-2 max-w-prose text-xs leading-relaxed">
            Net value is assets minus debt. {networkName === "Starknet" ? "Assets include reported deposits and collateral." : "Assets include shown wallet holdings, deposits, collateral and liquidity positions."}
            {" "}Partial totals include the balances and USD prices reported so far on {networkName ?? "the selected network"}.
          </p>
        )}
      </div>
    </section>
  );
}
