import React from "react";
import { formatUsdExact } from "~~/utils/formatNumber";

interface DashboardMetricsProps {
  netWorth: number;
  totalSupply: number;
  totalDebt: number;
  isLoading?: boolean;
  loadedSources?: number;
  expectedSources?: number;
  /** No wallet connected: the totals are unknown, so show a dash, not $0.00 (HANDOFF.md, rule 2) */
  unknown?: boolean;
}

/**
 * The totals row of the Positions hero (docs/redesign/screens/positions.html):
 * net position, supplied and debt on the selected network.
 *
 * Nothing is coloured: a debt existing is not a risk signal. While some protocols are still
 * loading the totals are partial, and the row says so instead of presenting them as final.
 *
 * TODO: the design adds "Next 30 days" and "You could save, yearly". Both need each position's
 * rate, which DashboardTotalsContext doesn't collect yet (it only has supplied / borrowed / net).
 */
export const DashboardMetrics: React.FC<DashboardMetricsProps> = ({
  netWorth,
  totalSupply,
  totalDebt,
  isLoading = false,
  loadedSources = 0,
  expectedSources = 0,
  unknown = false,
}) => {
  const metrics = [
    { label: "Net position", value: netWorth },
    { label: "Supplied", value: totalSupply },
    { label: "Debt", value: totalDebt },
  ];
  const partial = expectedSources > 0 && loadedSources < expectedSources;

  return (
    <div aria-live="polite">
      <dl className="m-0 flex flex-wrap gap-x-14 gap-y-4">
        {metrics.map(metric => (
          <div key={metric.label}>
            <dt className="text-k-muted text-sm">{metric.label}</dt>
            <dd className="font-display text-k-text m-0 whitespace-nowrap text-2xl">
              {isLoading ? (
                <span className="bg-k-raised mt-1.5 block h-6 w-28 animate-pulse rounded-md" aria-label="Loading" />
              ) : unknown ? (
                "\u2014"
              ) : (
                formatUsdExact(metric.value)
              )}
            </dd>
          </div>
        ))}
      </dl>
      {partial && !isLoading && (
        <p className="text-k-muted m-0 mt-3 text-sm" role="status">
          Still loading: {loadedSources} of {expectedSources} protocols counted so far.
        </p>
      )}
    </div>
  );
};
